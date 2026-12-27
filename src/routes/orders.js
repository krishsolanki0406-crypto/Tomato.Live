const router = require("express").Router();
const Joi = require("joi");
const Order = require("../models/Order");
const Restaurant = require("../models/Restaurant");
const Offer = require("../models/Offer");
const { auth, allow } = require("../middleware/auth");
const wrap = require("../utils/async");
const { enqueue } = require("../services/dispatchService");
const { broadcastOrder } = require("../services/realtime");
router.use(auth);
router.post("/",allow("customer"),wrap(async(req,res)=>{
  const key=req.get("Idempotency-Key"); if(!key) throw Object.assign(new Error("Idempotency-Key header required"),{status:400});
  const schema=Joi.object({restaurantId:Joi.string().required(),items:Joi.array().items(Joi.object({name:Joi.string().required(),quantity:Joi.number().integer().min(1).required(),price:Joi.number().min(0).required()})).min(1).required()});
  const {error,value}=schema.validate(req.body); if(error) throw Object.assign(new Error(error.message),{status:400});
  const old=await Order.findOne({customer:req.user._id,idempotencyKey:key}); if(old) return res.status(200).json({id:old._id,status:old.status,total:old.total});
  const restaurant=await Restaurant.findById(value.restaurantId); if(!restaurant) throw Object.assign(new Error("Restaurant not found"),{status:404});
  const total=value.items.reduce((s,i)=>s+i.quantity*i.price,0);
  const order=await Order.create({customer:req.user._id,restaurant:restaurant._id,items:value.items,total,idempotencyKey:key});
  res.status(201).json({id:order._id,status:order.status,total:order.total});
}));
router.post("/:id/status",allow("restaurant","admin"),wrap(async(req,res)=>{
  const allowed={PLACED:["ACCEPTED","CANCELLED"],ACCEPTED:["READY","CANCELLED"],READY:["CANCELLED"],PICKED_UP:["DELIVERED"]};
  const order=await Order.findById(req.params.id); if(!order) throw Object.assign(new Error("Order not found"),{status:404});
  const next=req.body.status;
  if(!allowed[order.status]?.includes(next)) throw Object.assign(new Error(`Illegal transition ${order.status} -> ${next}`),{status:409,code:"ILLEGAL_TRANSITION"});
  if(next==="ACCEPTED" && order.paymentStatus!=="PAID") throw Object.assign(new Error("Payment must succeed before order acceptance"),{status:409});
  order.status=next; await order.save();
  if(next==="READY" && order.paymentStatus==="PAID") await enqueue(order._id);
  broadcastOrder(order._id,{type:"status",status:order.status});
  res.json({id:order._id,status:order.status,total:order.total});
}));
router.get("/:id",allow("customer","restaurant","admin","rider"),wrap(async(req,res)=>{
  const order=await Order.findById(req.params.id).populate("rider");
  if(!order) throw Object.assign(new Error("Order not found"),{status:404});
  res.json({id:order._id,status:order.status,total:order.total,rider:order.rider?{id:order.rider._id,location:order.rider.location}:null,estimatedDeliveryAt:order.estimatedDeliveryAt});
}));
router.get("/:id/track",allow("customer","admin"),(req,res)=>{
  res.set({"Content-Type":"text/event-stream","Cache-Control":"no-cache","Connection":"keep-alive","X-Accel-Buffering":"no"}); res.flushHeaders?.();
  const { subscribe }=require("../services/realtime");
  const send=data=>res.write(`data: ${JSON.stringify(data)}\\n\\n`);
  subscribe(String(req.params.id),send); send({type:"connected",orderId:req.params.id});
  const keep=setInterval(()=>res.write(": keep-alive\\n\\n"),15000);
  req.on("close",()=>{clearInterval(keep);require("../services/realtime").unsubscribe(String(req.params.id),send);});
});
module.exports=router;
