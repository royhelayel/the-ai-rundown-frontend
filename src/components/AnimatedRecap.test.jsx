import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import AnimatedRecap from './AnimatedRecap';
import { setAnimationPreference } from '../hooks/useAnimationPreference';
import { clearStoryAnimationCache } from '../hooks/useStoryAnimations';
import { clearDailyMotionCache } from '../hooks/useDailyMotion';
import edition from './__fixtures__/editorial-drawings.json';
import approvedStories from './storyLed/approvedStories.json';

const text = 'Company A has made an announcement. Company B says the plan is not final.';
const sources = [{ text: 'Company A has made an announcement.', stories: [{ headline: 'A announces a plan', sources: [{ outlet: 'Outlet A', url: 'https://a.example' }] }] },
  { text: 'Company B says the plan is not final.', stories: [{ headline: 'B says plan is not final', sources: [{ outlet: 'Outlet B', url: 'https://b.example' }] }] }];
const props = { text, sourcesMap: sources, category: 'Technology', progress: 0, playing: false, duration: 30, speed: 1 };
beforeEach(() => { localStorage.clear(); clearStoryAnimationCache(); global.fetch = jest.fn(() => new Promise(()=>{})); });

test('an unavailable illustration shows the whole story instead of one final caption and an empty card',()=>{
 const full='Burnham said he would confront Putin at the summit. Britain will host the next summit in Manchester.';
 const {container}=render(<AnimatedRecap text={full} sourcesMap={[{text:full,stories:[{headline:'Summit plans'}]}]} category="Politics" day="2026-12-14" editorial progress={.99}/>);
 expect(container.querySelector('.rn-animated-recap')).toHaveAttribute('data-presentation','text');
 expect(container.querySelector('.rn-animated-recap-caption')).toHaveTextContent(full);
 expect(container.querySelector('.rn-listen-caption-line')).toBeNull();
});
test('slow and failed images keep readable text; the illustration gets space only after load',async()=>{
 clearDailyMotionCache();const full='Officials proposed an agreement. The proposal is not final.';
 const art={type:'illustration',policy:'world-three-families-v2',id:'e'.repeat(64),from:0,to:1,regions:[{top:0,bottom:1,at:0}]};
 fetch.mockImplementation(async url=>({ok:true,json:async()=>({version:1,entries:url.includes('/daily-motion/')?[{text:full,status:'ready',artifact:art}]:[]})}));
 const {container}=render(<AnimatedRecap text={full} sourcesMap={[{text:full,stories:[{headline:'Agreement proposed'}]}]} category="Politics" day="2026-12-14" editorial progress={.99}/>);
 await waitFor(()=>expect(container.querySelector('.rn-illustrated-news img')).not.toBeNull());
 expect(container.querySelector('.rn-animated-recap-stage')).toHaveStyle({display:'none'});
 expect(container.querySelector('.rn-animated-recap-caption')).toHaveTextContent(full);
 fireEvent.load(container.querySelector('.rn-illustrated-news img'));
 expect(container.querySelector('.rn-animated-recap')).toHaveAttribute('data-presentation','standard');
 expect(container.querySelector('.rn-animated-recap-stage').style.display).toBe('');
 fireEvent.error(container.querySelector('.rn-illustrated-news img'));
 expect(container.querySelector('.rn-animated-recap-stage')).toBeNull();
 expect(container.querySelector('.rn-animated-recap-caption')).toHaveTextContent(full);
});

test('approved story-led scenes keep source access and bypass the generic drawing lookup',()=>{
 const row=approvedStories.find(s=>s.story==='devices'),open=jest.fn();
 const {container,rerender}=render(<AnimatedRecap {...props} text={row.text} sourcesMap={[{text:row.text,stories:[{headline:'Keystone report',sources:[{outlet:'Original source',url:'https://source.example'}]}]}]} onOpenSources={open}/>);
 expect(container.querySelector('.rn-animated-recap-stage')).toHaveAttribute('data-scene','story-led');
 expect(container.querySelector('.rn-story-led')).toHaveAttribute('data-story','devices');
 expect(fetch).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'Original reporting: Original source'}));
 expect(open.mock.calls[0][0].items[0].summary).toBe(row.text);
 const value=container.querySelector('.rn-story-led').dataset.phase;
 rerender(<AnimatedRecap {...props} text={row.text} sourcesMap={[{text:row.text,stories:[]}]} progress={80}/>);
 expect(Number(container.querySelector('.rn-story-led').dataset.phase)).toBeGreaterThan(Number(value));
 act(()=>setAnimationPreference(false));
 expect(container.querySelector('.rn-story-led')).not.toBeInTheDocument();
 expect(screen.getByRole('region',{name:'Brief transcript'})).toHaveTextContent(row.text);
});

test('a reviewed edition drawing replaces the existing visual without changing its text or source action',async()=>{
  const entry=edition.entries[2], open=jest.fn();
  global.fetch=jest.fn(async()=>({ok:true,json:async()=>({version:1,entries:[{text:entry.text,plan:entry.plan,status:'ready'}]})}));
  const {container}=render(<AnimatedRecap {...props} text={entry.text} sourcesMap={[{text:entry.text,stories:[{headline:'Trust bank approved',sources:[{outlet:'Original outlet',url:'https://source.example'}]}]}]} onOpenSources={open}/>);
  await waitFor(()=>expect(container.querySelector('[data-generated-animation="true"]')).toBeInTheDocument());
  fireEvent.click(screen.getByRole('button',{name:/Original reporting/}));
  expect(open.mock.calls[0][0].items[0].summary).toBe(entry.text);
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('Microsoft uses its richer workforce explainer even when a generic drawing could exist',()=>{
 const text='Microsoft is offering buyouts to about 60,000 employees—roughly 27 percent of its workforce.';
 const {container,rerender}=render(<AnimatedRecap {...props} text={text} sourcesMap={[{text,stories:[]}]}/>);
 expect(container.querySelector('.rn-animated-recap-stage')).toHaveAttribute('data-scene','workforce');
 expect(container.querySelectorAll('.rn-recap-workforce>span')).toHaveLength(100);
 expect(fetch).not.toHaveBeenCalled();
 rerender(<AnimatedRecap {...props} text={text} sourcesMap={[{text,stories:[]}]} progress={90}/>);
 expect(container.querySelectorAll('.rn-recap-workforce>.is-highlighted')).toHaveLength(27);
});

test('an unavailable edition uses a compact text card without an empty stage or error',async()=>{
  global.fetch=jest.fn(async()=>({ok:true,json:async()=>({version:1,entries:[]})}));
  const {container}=render(<AnimatedRecap {...props}/>);
  await waitFor(()=>expect(fetch).toHaveBeenCalledTimes(1));
  expect(container.querySelector('.rn-animated-recap-stage')).toBeNull();
  expect(container.querySelector('[data-presentation="text"]')).toBeInTheDocument();
  expect(container.querySelector('.rn-animated-recap-caption')).toHaveTextContent('Company A has made an announcement.');
  expect(screen.queryByText(/Animation is temporarily unavailable/)).not.toBeInTheDocument();
  expect(screen.getByRole('heading')).toHaveTextContent('A announces a plan');
});

test('animation toggle stays local and preserves the actual current update and sources', () => {
  const open = jest.fn();
  const { rerender, container } = render(<AnimatedRecap {...props} onOpenSources={open} />);
  act(() => setAnimationPreference(false));
  expect(localStorage.getItem('radionews_recap_animation')).toBe('off');
  expect(container.querySelector('video')).toBeNull();
  expect(container.querySelector('audio')).toBeNull();
  rerender(<AnimatedRecap {...props} progress={90} onOpenSources={open} />);
  expect(screen.getByRole('region', { name: 'Brief transcript' })).toHaveTextContent('Company A has made an announcement.');
  expect(screen.getByText('Company B says the plan is not final.')).toHaveAttribute('data-current', 'true');
  fireEvent.click(screen.getByRole('button', { name: /Original reporting: Outlet B/ }));
  expect(open.mock.calls[0][0].items[0].sources[0].outlet).toBe('Outlet B');
  expect(open.mock.calls[0][0].items[0].summary).toContain('not final');
});

test('saved animation preference survives a new recap without exposing an on-card toggle or more action', () => {
  localStorage.setItem('radionews_recap_animation', 'off');
  const open = jest.fn();
  render(<AnimatedRecap {...props} sourcesMap={null} onOpenSources={open} />);
  expect(screen.queryByRole('button', { name: /Turn animation/ })).not.toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Brief transcript' })).toHaveTextContent('Company A has made an announcement.');
  expect(screen.getByRole('region', { name: 'Brief transcript' })).toHaveTextContent('Company B says the plan is not final.');
  act(() => setAnimationPreference(true));
  expect(screen.queryByRole('region', { name: 'Brief transcript' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Read this complete update' })).not.toBeInTheDocument();
});


test('reading swipes horizontally, preserves the source of the chosen update, and returns a seek target', async () => {
  const change = jest.fn(), open = jest.fn();
  render(<AnimatedRecap {...props} reading onChangeReading={change} onOpenSources={open} />);
  const reader = screen.getByRole('region', { name: 'Swipeable news text' });
  expect(screen.queryByRole('button', { name: /Turn animation/ })).not.toBeInTheDocument();
  fireEvent.keyDown(reader, { key: 'ArrowRight' });
  expect(await screen.findByRole('heading', {name:'B says plan is not final'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Original reporting: Outlet B/ }));
  expect(open.mock.calls[0][0].items[0].sources[0].outlet).toBe('Outlet B');
  fireEvent.click(screen.getByRole('button', { name: 'Listen', exact: true }));
  expect(change.mock.calls[0][0]).toBe(false);
  expect(change.mock.calls[0][1]).toBeGreaterThan(0);
});

test('returning to Listen without a reading swipe preserves the exact audio position', () => {
  const change = jest.fn();
  render(<AnimatedRecap {...props} reading progress={90} onChangeReading={change} />);
  fireEvent.click(screen.getByRole('button', { name: 'Listen', exact: true }));
  expect(change).toHaveBeenCalledWith(false, undefined);
});

test('reading update boundaries advance the topic only when one exists', async () => {
  const next = jest.fn(), previous = jest.fn();
  const { rerender } = render(<AnimatedRecap {...props} reading onNext={next} onPrev={previous} canNext />);
  const reader = screen.getByRole('region', { name: 'Swipeable news text' });
  fireEvent.keyDown(reader, { key: 'ArrowLeft' }); expect(previous).not.toHaveBeenCalled();
  fireEvent.keyDown(reader, { key: 'ArrowRight' });
  await screen.findByRole('heading', {name:'B says plan is not final'});
  fireEvent.keyDown(reader, { key: 'ArrowRight' });
  await waitFor(() => expect(next).toHaveBeenCalledTimes(1));
  rerender(<AnimatedRecap {...props} reading onNext={next} onPrev={previous} />);
  fireEvent.keyDown(reader, { key: 'ArrowRight' }); expect(next).toHaveBeenCalledTimes(1);
});


test('audio captions show the complete current sentence, changing on narration and reverse seeking', () => {
  const text = 'Officials say the proposed launch could happen in 2027, but the date has not been confirmed by the company. Tests continue next month.';
  const propsWithText = { ...props, text, sourcesMap: [{ text, stories: [] }] };
  const { container, rerender } = render(<AnimatedRecap {...propsWithText} />);
  const caption = () => container.querySelector('.rn-animated-recap-caption p');
  expect(caption()).toHaveTextContent(text.split('. ')[0] + '.');
  expect(caption()).not.toHaveTextContent('Tests continue');
  expect(screen.queryByText('more')).not.toBeInTheDocument();
  rerender(<AnimatedRecap {...propsWithText} progress={95} />);
  expect(caption()).toHaveTextContent('Tests continue next month.');
  rerender(<AnimatedRecap {...propsWithText} progress={0} />);
  expect(caption()).toHaveTextContent('Officials say');
});

test('read status follows each original story in animated and reading presentations', async () => {
  const getStoryAction = headline => ({ read: headline.startsWith('A'), interesting: false, toggle: jest.fn() });
  const { rerender } = render(<AnimatedRecap {...props} getStoryAction={getStoryAction} />);
  expect(screen.getByText('Read')).toBeInTheDocument();
  rerender(<AnimatedRecap {...props} progress={95} getStoryAction={getStoryAction} />);
  expect(screen.getByText('Unread')).toBeInTheDocument();
  rerender(<AnimatedRecap {...props} progress={95} reading getStoryAction={getStoryAction} />);
  expect(screen.getByText('Unread')).toBeInTheDocument();
  fireEvent.keyDown(screen.getByRole('region', {name:'Swipeable news text'}), {key:'ArrowLeft'});
  expect(await screen.findByText('Read')).toBeInTheDocument();
});


test('late artwork waits until a new playback session and never interrupts playback or pause',async()=>{
  const entry=edition.entries[2];
  let resolve;
  global.fetch=jest.fn(()=>new Promise(done=>{resolve=done;}));
  const row={...props,text:entry.text,sourcesMap:[{text:entry.text,stories:[]}]};
  const {container,rerender}=render(<AnimatedRecap {...row} playbackActive playing/>);
  await waitFor(()=>expect(resolve).toBeDefined());
  await act(async()=>resolve({ok:true,json:async()=>({version:1,entries:[{text:entry.text,plan:entry.plan,status:'ready'}]})}));
  expect(container.querySelector('.rn-animated-recap-stage')).toBeNull();
  rerender(<AnimatedRecap {...row} playbackActive playing={false}/>);
  expect(container.querySelector('.rn-animated-recap-stage')).toBeNull();
  rerender(<AnimatedRecap {...row} playbackActive={false} playing={false}/>);
  expect(container.querySelector('.rn-animated-recap-stage')).toBeNull();
  rerender(<AnimatedRecap {...row} playbackActive playing/>);
  expect(container.querySelector('[data-generated-animation="true"]')).toBeInTheDocument();
  rerender(<AnimatedRecap {...props} playbackActive playing/>);
  expect(container.querySelector('.rn-animated-recap-stage')).toBeNull();
  expect(screen.getByRole('heading')).toHaveTextContent('A announces a plan');
});

test('reading follows a horizontal drag, exits before changing text, and enters from the matching side',()=>{
 jest.useFakeTimers();const original=window.PointerEvent;window.PointerEvent=MouseEvent;
 const {container,unmount}=render(<AnimatedRecap {...props} reading/>);
 const reader=screen.getByRole('region',{name:'Swipeable news text'});
 fireEvent.pointerDown(reader,{clientX:240,clientY:120,button:0});
 fireEvent.pointerMove(reader,{clientX:130,clientY:123});
 expect(container.querySelector('.rn-brief-reader-copy').style.transform).toContain('translateX(-');
 fireEvent.pointerUp(reader,{clientX:100,clientY:123});
 expect(screen.getByRole('heading')).toHaveTextContent('A announces a plan');
 act(()=>jest.advanceTimersByTime(160));
 expect(screen.getByRole('heading')).toHaveTextContent('B says plan is not final');
 expect(container.querySelector('.rn-brief-reader-copy').style.animation).toContain('rn-reader-enter-next');
 fireEvent.keyDown(reader,{key:'ArrowLeft'});act(()=>jest.advanceTimersByTime(160));
 expect(screen.getByRole('heading')).toHaveTextContent('A announces a plan');
 expect(container.querySelector('.rn-brief-reader-copy').style.animation).toContain('rn-reader-enter-prev');
 unmount();window.PointerEvent=original;jest.useRealTimers();
});
test('leaving a reading update during its exit cancels the pending navigation',()=>{
 jest.useFakeTimers();const next=jest.fn();const{unmount}=render(<AnimatedRecap {...props} reading progress={95} canNext onNext={next}/>);
 fireEvent.keyDown(screen.getByRole('region',{name:'Swipeable news text'}),{key:'ArrowRight'});
 unmount();act(()=>jest.advanceTimersByTime(500));expect(next).not.toHaveBeenCalled();jest.useRealTimers();
});
test('reduced motion switches reading updates immediately without a travel animation',()=>{
 const original=window.matchMedia;window.matchMedia=jest.fn(query=>({matches:query.includes('prefers-reduced-motion'),addEventListener:()=>{},removeEventListener:()=>{}}));
 const{container,unmount}=render(<AnimatedRecap {...props} reading/>);
 fireEvent.keyDown(screen.getByRole('region',{name:'Swipeable news text'}),{key:'ArrowRight'});
 expect(screen.getByRole('heading')).toHaveTextContent('B says plan is not final');expect(container.querySelector('.rn-brief-reader-copy').style.animation).toBe('none');
 unmount();window.matchMedia=original;
});

test('parent-owned story progress is not duplicated inside the moving article in Listen or Read',()=>{
 const {container,rerender}=render(<AnimatedRecap {...props} editorial externalCount={12} hideProgressRail/>);
 expect(container.querySelector('.rn-brief-dots')).toBeNull();
 rerender(<AnimatedRecap {...props} editorial externalCount={12} hideProgressRail reading/>);
 expect(container.querySelector('.rn-brief-dots')).toBeNull();
 rerender(<AnimatedRecap {...props} editorial externalCount={12} reading/>);
 expect(screen.getAllByRole('button',{name:/Update \d+ of 12/})).toHaveLength(12);
});
