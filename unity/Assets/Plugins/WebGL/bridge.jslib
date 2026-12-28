// Adapter between C# (Bridge/Native.cs) and public/shell/bridge.js, which the page installs as
// window.GameBridge before Unity starts. Pointers are turned into views at the moment of the call,
// because the wasm heap is replaced whenever it grows.
var BridgeLib = {
  $BridgeUtil: {
    text: function (s) {
      var size = lengthBytesUTF8(s) + 1;
      var ptr = _malloc(size);
      stringToUTF8(s, ptr, size);
      return ptr; // the IL2CPP marshaller frees it
    },
    f32: function (ptr, count) { return HEAPF32.subarray(ptr >> 2, (ptr >> 2) + count); },
    i32: function (ptr, count) { return HEAP32.subarray(ptr >> 2, (ptr >> 2) + count); },
  },

  GB_PageReady: function () { if (window.GameBridge.page.ready) window.GameBridge.page.ready(); },
  GB_PageStatus: function (text) { if (window.GameBridge.page.status) window.GameBridge.page.status(UTF8ToString(text)); },

  // 1 when the fingers are the main way to point: phones and tablets.
  GB_Touch: function () { return window.matchMedia('(hover: none) and (pointer: coarse)').matches ? 1 : 0; },

  GB_SetUpPad: function () { if (window.GameControllers) window.GameControllers.again(); },

  // Unity leaves its typing bar on a phone open when the field loses the focus.
  GB_EndTyping: function () {
    var field = document.querySelector('body > div input:not([type=button]), body > div textarea');
    if (field) { field.focus(); field.blur(); }
  },

  GB_Copy: function (text) { window.GameBridge.copy(UTF8ToString(text)); },

  GB_Reload: function () { if (window.GameBridge.page.reload) window.GameBridge.page.reload(); },

  GB_Catalog: function () { return BridgeUtil.text(window.GameBridge.catalog); },
  GB_NextMessage: function () { return BridgeUtil.text(window.GameBridge.nextMessage()); },
  GB_HasMessage: function () { return window.GameBridge.messages.length; },
  GB_Send: function (json) { return window.GameBridge.send(UTF8ToString(json)) ? 1 : 0; },
  GB_String: function (id) { return BridgeUtil.text(window.GameBridge.strings.get(id)); },

  GB_Request: function (id, method, path, body) {
    window.GameBridge.request(id, UTF8ToString(method), UTF8ToString(path), UTF8ToString(body));
  },
  GB_HasToken: function () { return window.GameBridge.token() ? 1 : 0; },
  GB_SetToken: function (token) { window.GameBridge.setToken(UTF8ToString(token)); },
  GB_Connect: function () { window.GameBridge.connect(); },
  GB_Disconnect: function () { window.GameBridge.disconnect(); },

  GB_LoadWorld: function (map, seed) { window.GameBridge.loadWorld(UTF8ToString(map), seed); },
  GB_WorldInfo: function (ptr, count) { window.GameBridge.view.info(BridgeUtil.f32(ptr, count)); },
  GB_WorldMeta: function () { return BridgeUtil.text(window.GameBridge.view.metaJson()); },
  GB_CopyHeights: function (ptr, count) { window.GameBridge.view.copyHeights(BridgeUtil.f32(ptr, count)); },
  GB_CopyBiomes: function (ptr, count) { window.GameBridge.view.copyBiomes(HEAPU8.subarray(ptr, ptr + count)); },
  GB_CopyProps: function (ptr, count) { window.GameBridge.view.copyProps(BridgeUtil.f32(ptr, count)); },
  GB_CopyChests: function (ptr, count) { window.GameBridge.view.copyChests(BridgeUtil.f32(ptr, count)); },
  GB_CopyCamps: function (ptr, count) { window.GameBridge.view.copyCamps(BridgeUtil.f32(ptr, count)); },
  GB_HeightAt: function (x, z) { return window.GameBridge.heightAt(x, z); },
  GB_GroundAt: function (x, z, y) { return window.GameBridge.groundAt(x, z, y); },
  GB_Raycast: function (ox, oy, oz, dx, dy, dz, max, ignoreThin) {
    return window.GameBridge.raycast(ox, oy, oz, dx, dy, dz, max, ignoreThin !== 0);
  },

  GB_NextSnapshot: function (header, headerLen, ents, entsLen, gone, goneLen, events, eventsLen, me, meLen) {
    return window.GameBridge.snaps.next(
      BridgeUtil.i32(header, headerLen), BridgeUtil.f32(ents, entsLen), BridgeUtil.i32(gone, goneLen),
      BridgeUtil.f32(events, eventsLen), BridgeUtil.f32(me, meLen)) ? 1 : 0;
  },
  GB_MotorStep: function (dt, control, controlLen, out, outLen) {
    window.GameBridge.motor.step(dt, BridgeUtil.f32(control, controlLen), BridgeUtil.f32(out, outLen));
  },
};

autoAddDeps(BridgeLib, '$BridgeUtil');
mergeInto(LibraryManager.library, BridgeLib);
