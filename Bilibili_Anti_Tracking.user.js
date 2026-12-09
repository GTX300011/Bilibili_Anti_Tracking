// ==UserScript==
// @name         Bilibili 去跟踪参数
// @namespace    https://github.com/GTX300011/Bilibili_Anti_Tracking
// @version      1.0.1
// @description  打开 B 站时自动去掉 spm_id_from、trackid、vd_source、share_* 等跟踪参数：地址栏、站内路由、链接点击和 window.open 都会清理，不影响播放与站内跳转。
// @author       GTX300011
// @license      MIT
// @tag          bilibili
// @tag          去跟踪参数
// @tag          隐私保护
// @homepageURL  https://github.com/GTX300011/Bilibili_Anti_Tracking
// @supportURL   https://github.com/GTX300011/Bilibili_Anti_Tracking/issues
// @match        *://*.bilibili.com/*
// @match        *://bilibili.com/*
// @match        *://b23.tv/*
// @grant        none
// @run-at       document-start
// ==/UserScript==

(function () {
  'use strict';

  var W = (typeof unsafeWindow !== 'undefined' && unsafeWindow) ? unsafeWindow : window;
  var D = document;

  if (!W || W.__BAT_CLEANER_INSTALLED__) return;
  W.__BAT_CLEANER_INSTALLED__ = true;

  /* ============================== 配置 ============================== */

  // 需要去掉的跟踪参数（完整名字，全部小写匹配）
  var TRACKING_EXACT = Object.create(null);
  (
    'spm spm_id spmid spm_id_from from_source from_spmid from_module ' +
    'trackid track_id unique_k bcut_source ' +
    'vd_source msource csource bsource bbiz ' +
    'seid session_id ' +
    'share_source share_medium share_plat share_session_id share_tag ' +
    'share_from share_times share_id share_origin ' +
    'buvid buvid3 buvid4 buvid_fp b_nut b_lsid _uuid bbid ' +
    'plat_id is_story_h5 timestamp hot_rank live_from'
  ).split(' ').forEach(function (k) { TRACKING_EXACT[k] = true; });

  // 按前缀去掉（应对 B 站以后新增的同类参数）
  var TRACKING_PREFIX = [
    'spm',        // spm_id_from / spmid / spm_id ...
    'share_',     // share_source / share_medium / share_plat ...
    'buvid',      // buvid / buvid3 / buvid4 / buvid_fp
    'bcut_',      // bcut_source
    'from_spmid', // from_spmid
    'trackid',    // trackid
    'track_',     // track_id ...
    'vd_source',  // vd_source
  ];

  // 功能参数，永不删除（哪怕撞上前缀规则）
  var KEEP_PARAMS = Object.create(null);
  (
    'p t bvid aid cid mid page page_size keyword search_type order tab type oid ' +
    'duration sort navhide autoplay danmaku muted loop from'
  ).split(' ').forEach(function (k) { KEEP_PARAMS[k] = true; });

  var DEBUG = false;

  /* ============================== 判断 ============================== */

  function isTrackingParam(name) {
    var k = String(name || '').toLowerCase();
    if (!k || KEEP_PARAMS[k]) return false;
    if (TRACKING_EXACT[k]) return true;
    for (var i = 0; i < TRACKING_PREFIX.length; i++) {
      var p = TRACKING_PREFIX[i];
      if (k.length >= p.length && k.slice(0, p.length) === p) return true;
    }
    return false;
  }

  function currentHref() {
    try {
      return (W.location && W.location.href) || '';
    } catch (e) {
      return '';
    }
  }

  // 清理一个地址里的跟踪参数；没变化时原样返回（保持字符串不变，避免无谓改写）
  function cleanUrl(input) {
    var raw = (input === null || input === undefined) ? '' : String(input);
    var s = raw.trim();
    if (!s) return raw;
    if (/^(javascript|mailto|tel|data|blob|about|chrome|edge|file):/i.test(s)) return raw;

    var base = currentHref() || 'https://www.bilibili.com/';
    var u;
    try {
      u = new URL(s, base);
    } catch (e) {
      return raw;
    }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return raw;
    if (!u.search || u.search === '?') return raw;

    var params = u.searchParams;
    var names = [];
    params.forEach(function (_v, k) { names.push(k); });

    var changed = false;
    for (var i = 0; i < names.length; i++) {
      if (isTrackingParam(names[i])) {
        params.delete(names[i]);
        changed = true;
      }
    }
    if (!changed) return raw;

    var qs = params.toString();
    u.search = qs ? '?' + qs : '';

    // 输入是相对地址时，尽量返回相对地址，别把整站链接都改成绝对地址
    var out = u.href;
    if (s.charAt(0) === '/' && s.charAt(1) !== '/') {
      out = u.pathname + (u.search || '') + (u.hash || '');
    }
    if (DEBUG) console.debug('[Bilibili 去跟踪]', raw, '->', out);
    return out;
  }

  /* ========================= 1. 清理当前地址 ========================= */

  var H = W.history;
  var nativeReplace = H && H.replaceState;
  var nativePush = H && H.pushState;

  function cleanLocation() {
    try {
      var href = currentHref();
      if (!href) return;
      var cleaned = cleanUrl(href);
      if (cleaned && cleaned !== href && typeof nativeReplace === 'function') {
        nativeReplace.call(H, H.state, '', cleaned);
      }
    } catch (e) { /* 忽略：地址栏清理失败不该影响页面 */ }
  }

  /* ==================== 2. 接管站内路由（pushState） ==================== */
  // B 站是单页应用，点视频卡片时由前端 pushState 拼上 spm_id_from / trackid。
  // 在这里先改干净，地址栏就不会出现跟踪参数；同时不影响其它脚本对 history 的包装（链式调用）。

  function wrapHistory(name, native) {
    if (typeof native !== 'function') return;
    H[name] = function (state, title, url) {
      if (arguments.length > 2 && url !== null && url !== undefined) {
        var cleaned = cleanUrl(String(url));
        if (cleaned !== String(url)) {
          try {
            return native.call(H, state, title, cleaned);
          } catch (e) { /* 落到下面的原样调用 */ }
        }
      }
      return native.apply(H, arguments);
    };
  }

  try {
    wrapHistory('pushState', nativePush);
    wrapHistory('replaceState', nativeReplace);
  } catch (e) { /* history 不可写就算了 */ }

  /* ==================== 3. 清理链接、window.open ==================== */

  function cleanAnchor(a) {
    var raw = a.getAttribute('href');
    if (!raw) return;
    var cleaned = cleanUrl(raw);
    if (cleaned && cleaned !== raw) {
      try { a.setAttribute('href', cleaned); } catch (e) { /* 忽略 */ }
    }
  }

  function anchorOf(e) {
    if (!e) return null;
    var path = (typeof e.composedPath === 'function') ? e.composedPath() : null;
    if (path && path.length) {
      for (var i = 0; i < path.length; i++) {
        var n = path[i];
        if (n && n.nodeType === 1) {
          var tag = n.tagName;
          if ((tag === 'A' || tag === 'AREA') && n.hasAttribute('href')) return n;
        }
      }
    }
    var el = e.target;
    while (el && el.nodeType === 1) {
      if ((el.tagName === 'A' || el.tagName === 'AREA') && el.hasAttribute('href')) return el;
      el = el.parentElement || (el.getRootNode && el.getRootNode().host) || null;
    }
    return null;
  }

  // 点击 / 悬停 / 聚焦时把 href 改干净：不改 target、不 preventDefault，
  // 所以「原页面打开」这类脚本仍能正常工作。
  ['pointerover', 'pointerdown', 'mousedown', 'click', 'auxclick', 'focusin'].forEach(function (type) {
    D.addEventListener(type, function (e) {
      var a = anchorOf(e);
      if (a) cleanAnchor(a);
    }, true);
  });

  // 链式接管 window.open：只改第一个参数，其余行为交给原来的实现。
  // 这样和「原页面打开（增强版）」互相叠加也不会打架。
  try {
    var nativeOpen = W.open;
    if (typeof nativeOpen === 'function') {
      W.open = function (url) {
        var args = [];
        for (var i = 0; i < arguments.length; i++) args.push(arguments[i]);
        if (args.length > 0 && args[0] !== null && args[0] !== undefined) {
          var cleaned = cleanUrl(String(args[0]));
          if (cleaned !== String(args[0])) args[0] = cleaned;
        }
        return nativeOpen.apply(W, args);
      };
    }
  } catch (e) { /* 忽略 */ }

  /* ==================== 4. 页面加载后扫一遍 ==================== */

  function sweep(root) {
    try {
      var list = (root || D).querySelectorAll('a[href], area[href]');
      for (var i = 0; i < list.length; i++) {
        var href = list[i].getAttribute('href');
        if (href && href.indexOf('?') !== -1) cleanAnchor(list[i]);
      }
    } catch (e) { /* 忽略 */ }
  }

  function idle(fn) {
    if (typeof W.requestIdleCallback === 'function') {
      W.requestIdleCallback(fn, { timeout: 2000 });
    } else {
      setTimeout(fn, 300);
    }
  }

  function onReady() {
    cleanLocation();
    sweep(D);
    idle(function () { cleanLocation(); sweep(D); });
  }

  cleanLocation();
  if (D.readyState === 'loading') {
    D.addEventListener('DOMContentLoaded', onReady, true);
  } else {
    onReady();
  }
  W.addEventListener('load', function () { cleanLocation(); sweep(D); }, true);
  W.addEventListener('pageshow', function () { setTimeout(cleanLocation, 0); }, true);
  W.addEventListener('popstate', function () { setTimeout(cleanLocation, 0); }, true);
  W.addEventListener('hashchange', function () { setTimeout(cleanLocation, 0); }, true);

  /* ==================== 测试钩子（仅 Node 测试用） ==================== */

  if (typeof __BAT_TEST__ !== 'undefined' && __BAT_TEST__) {
    W.__BAT_STATE__ = {
      cleanUrl: cleanUrl,
      isTrackingParam: isTrackingParam,
      cleanAnchor: cleanAnchor,
      cleanLocation: cleanLocation,
    };
  }
})();
