import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

const SOURCE = fs.readFileSync(new URL('../Bilibili_Anti_Tracking.user.js', import.meta.url), 'utf8');

function load(pageUrl) {
  const calls = { replaceState: [], pushState: [], open: [] };
  const noop = () => {};

  const windowStub = {
    location: { href: pageUrl, assign: noop },
    history: {
      state: null,
      pushState: (...args) => calls.pushState.push(args),
      replaceState: (...args) => calls.replaceState.push(args),
    },
    open: (...args) => { calls.open.push(args); return null; },
    addEventListener: noop,
  };
  const documentStub = {
    readyState: 'complete',
    addEventListener: noop,
    querySelectorAll: () => [],
  };

  const sandbox = {
    window: windowStub,
    document: documentStub,
    location: windowStub.location,
    history: windowStub.history,
    URL,
    URLSearchParams,
    setTimeout: (fn) => { /* 测试里不跑延迟任务 */ return 0; },
    console,
    __BAT_TEST__: true,
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(SOURCE, sandbox, { filename: 'Bilibili_Anti_Tracking.user.js' });

  return { api: sandbox.window.__BAT_STATE__, window: windowStub, calls };
}

test('主页 spm_id_from 被去掉', () => {
  const { api } = load('https://www.bilibili.com/');
  assert.equal(api.cleanUrl('https://www.bilibili.com/?spm_id_from=333.788.0.0'), 'https://www.bilibili.com/');
});

test('视频页 trackid + spm_id_from 被去掉，p/t 保留', () => {
  const { api } = load('https://www.bilibili.com/');
  const input = 'https://www.bilibili.com/video/BV1srKCzEpMm/?trackid=web_pegasus_0.router-web-pegasus-2479516-gfii4.1796714605215.415&spm_id_from=333.1007.tianma.1-2-2.click&p=2&t=30';
  assert.equal(api.cleanUrl(input), 'https://www.bilibili.com/video/BV1srKCzEpMm/?p=2&t=30');
});

test('移动端分享参数被去掉，keyword / mid 保留', () => {
  const { api } = load('https://www.bilibili.com/');
  const input = 'https://www.bilibili.com/video/BV1x?buvid=abc&is_story_h5=false&mid=123&plat_id=114&share_from=ugc&share_medium=android&share_plat=android&share_session_id=1&share_source=COPY&share_tag=s_i&timestamp=1700000000&unique_k=abc';
  assert.equal(api.cleanUrl(input), 'https://www.bilibili.com/video/BV1x?mid=123');
  assert.equal(
    api.cleanUrl('https://search.bilibili.com/all?keyword=%E5%8E%9F%E7%A5%9E&spm_id_from=333.1007'),
    'https://search.bilibili.com/all?keyword=%E5%8E%9F%E7%A5%9E'
  );
});

test('搜索页去参数时保留完整编码的 keyword', () => {
  const { api } = load('https://www.bilibili.com/');
  assert.equal(
    api.cleanUrl('https://search.bilibili.com/all?keyword=%E5%8E%9F%E7%A5%9E&spm_id_from=333.1007&sort=totalrank'),
    'https://search.bilibili.com/all?keyword=%E5%8E%9F%E7%A5%9E&sort=totalrank'
  );
});

test('没有跟踪参数时原样返回同一个字符串', () => {
  const { api } = load('https://www.bilibili.com/');
  const input = 'https://www.bilibili.com/video/BV1?p=2#reply';
  assert.equal(api.cleanUrl(input), input);
  assert.equal(api.cleanUrl('javascript:void(0)'), 'javascript:void(0)');
});

test('相对地址保持相对', () => {
  const { api } = load('https://www.bilibili.com/');
  assert.equal(api.cleanUrl('/video/BV1?spm_id_from=333.1&p=3'), '/video/BV1?p=3');
});

test('pushState 里的跟踪参数也会被清理', () => {
  const { window, calls } = load('https://www.bilibili.com/');
  window.history.pushState({ a: 1 }, '', '/video/BV1?spm_id_from=333.1007&p=2');
  assert.deepEqual(calls.pushState[0], [{ a: 1 }, '', '/video/BV1?p=2']);
});

test('window.open 只清 URL，其余参数透传', () => {
  const { window, calls } = load('https://www.bilibili.com/');
  window.open('https://www.bilibili.com/video/BV1?spm_id_from=333.788', '_blank', 'noopener');
  assert.deepEqual(calls.open[0], ['https://www.bilibili.com/video/BV1', '_blank', 'noopener']);
});

test('首次加载即清理地址栏', () => {
  const { calls } = load('https://www.bilibili.com/?spm_id_from=333.788.0.0');
  assert.equal(calls.replaceState.length > 0, true);
  assert.equal(calls.replaceState[0][2], 'https://www.bilibili.com/');
});
