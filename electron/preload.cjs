const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('isDesktopApp', true);
