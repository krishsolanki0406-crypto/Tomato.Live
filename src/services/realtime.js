const listeners=new Map();
function subscribe(id,fn){if(!listeners.has(id))listeners.set(id,new Set());listeners.get(id).add(fn);}
function unsubscribe(id,fn){listeners.get(id)?.delete(fn);if(!listeners.get(id)?.size)listeners.delete(id);}
function broadcastOrder(id,event){for(const fn of listeners.get(String(id))||[])try{fn(event);}catch(e){}}
module.exports={subscribe,unsubscribe,broadcastOrder};
