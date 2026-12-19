// API Web utilisées par les formulaires, le scanner et les imports sur Android 10.
;(()=>{
  if(!Element.prototype.replaceChildren){
    for(const prototype of [Element.prototype,DocumentFragment.prototype]){
      Object.defineProperty(prototype,'replaceChildren',{configurable:true,writable:true,value:function(...nodes){
        const fragment=document.createDocumentFragment()
        fragment.append(...nodes)
        this.textContent=''
        this.appendChild(fragment)
      }})
    }
  }
  if(!AbortSignal.timeout)AbortSignal.timeout=ms=>{
    const controller=new AbortController()
    setTimeout(()=>controller.abort(),ms)
    return controller.signal
  }
  if(!Blob.prototype.text)Blob.prototype.text=function(){return new Response(this).text()}
  if(!Blob.prototype.arrayBuffer)Blob.prototype.arrayBuffer=function(){return new Response(this).arrayBuffer()}
  if(!Blob.prototype.stream)Blob.prototype.stream=function(){return new Response(this).body}
  if(!ReadableStream.prototype[Symbol.asyncIterator]){
    ReadableStream.prototype[Symbol.asyncIterator]=async function*(){
      const reader=this.getReader()
      try{
        while(true){
          const {done,value}=await reader.read()
          if(done)return
          yield value
        }
      }finally{reader.releaseLock()}
    }
  }
  try{new DecompressionStream('deflate-raw')}catch{
    const native=self.DecompressionStream
    self.DecompressionStream=class {
      constructor(format){
        if(format!=='deflate-raw'){
          if(native)return new native(format)
          throw new TypeError('Compression non prise en charge')
        }
        const inflate=new pako.Inflate({raw:true})
        let size=0
        return new TransformStream({
          start(controller){
            inflate.onData=chunk=>{
              size+=chunk.length
              if(size>4*1024*1024)throw Error('Feuille de plus de 4 Mo')
              controller.enqueue(chunk)
            }
          },
          transform(chunk){
            if(!inflate.push(chunk,false))throw Error('Archive invalide')
          },
          flush(){
            if(!inflate.ended||inflate.err)throw Error('Archive tronquée')
          }
        })
      }
    }
  }
})()
