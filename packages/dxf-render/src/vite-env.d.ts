/// <reference types="vite/client" />

declare module "*?worker&inline" {
  const WorkerConstructor: new () => Worker;
  export default WorkerConstructor;
}

declare module "*?arraybuffer" {
  const buffer: ArrayBuffer;
  export default buffer;
}
