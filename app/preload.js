const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('desk',{
  status:t=>ipcRenderer.send('status',String(t)),
  alert:(title,body)=>ipcRenderer.send('alert',String(title),String(body)),
  onRefresh:f=>ipcRenderer.on('refresh',()=>f())
});
