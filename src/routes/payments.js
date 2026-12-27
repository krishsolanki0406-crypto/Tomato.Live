const router=require("express").Router();
const crypto=require("crypto");
const Order=require("../models/Order");
const PaymentEvent=require("../models/PaymentEvent");
const {enqueue}=require("../services/dispatchService");
const wrap=require("../utils/async");
router.post("/webhook",wrap(async(req,res)=>{
  const sig=req.get("X-Signature")||""; const match=sig.match(/^t=(\\d+),v1=([a-f0-9]+)$/i);
  if(!match) throw Object.assign(new Error("Invalid signature format"),{status:401});
  const t=Number(match[1]); if(Math.abs(Date.now()/1000-t)>300) throw Object.assign(new Error("Webhook timestamp outside tolerance"),{status:401});
  const expected=crypto.createHmac("sha256",process.env.WEBHOOK_SECRET).update(`${t}.${req.rawBody}`).digest("hex");
  const a=Buffer.from(expected),b=Buffer.from(match[2]); if(a.length!==b.length||!crypto.timingSafeEqual(a,b)) throw Object.assign(new Error("Invalid webhook signature"),{status:401});
  const {id,type,data}=req.body||{}; if(!id||type!=="payment.succeeded"||!data?.order_id) throw Object.assign(new Error("Invalid payment event"),{status:400});
  const exists=await PaymentEvent.findOne({eventId:id}); if(exists) return res.json({received:true,duplicate:true});
  const order=await Order.findById(data.order_id); if(!order) throw Object.assign(new Error("Order not found"),{status:404});
  if(Number(data.amount)!==Number(order.total)) throw Object.assign(new Error("Payment amount mismatch"),{status:400});
  try { await PaymentEvent.create({eventId:id,order:order._id,type,amount:data.amount}); } catch(e) { if(e.code===11000) return res.json({received:true,duplicate:true}); throw e; }
  order.paymentStatus="PAID"; await order.save();
  if(order.status==="READY") await enqueue(order._id);
  res.json({received:true,duplicate:false});
}));
module.exports=router;
