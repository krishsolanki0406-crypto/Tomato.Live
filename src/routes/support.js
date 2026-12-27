const router=require("express").Router();
const {auth,allow}=require("../middleware/auth");
const Order=require("../models/Order");
const wrap=require("../utils/async");
router.post("/ask",auth,allow("customer","admin","restaurant"),wrap(async(req,res)=>{
  const q=String(req.body.question||"").toLowerCase();
  const orderId=req.body.order_id;
  if(!orderId) throw Object.assign(new Error("order_id is required"),{status:400});
  const order=await Order.findById(orderId).populate("rider");
  if(!order) throw Object.assign(new Error("Order not found"),{status:404});
  if(req.user.role==="customer"&&String(order.customer)!==String(req.user._id)) throw Object.assign(new Error("Forbidden"),{status:403});
  let answer;
  if(q.includes("where")||q.includes("track")) answer=order.rider?.location?`Your order is ${order.status}. The assigned rider's latest location is latitude ${order.rider.location.lat}, longitude ${order.rider.location.lng}.`:`Your order is ${order.status}. A rider location is not available yet.`;
  else if(q.includes("late")||q.includes("delay")) answer=order.delayReason?`The recorded delay reason is: ${order.delayReason}. Current order status: ${order.status}.`:`No delay reason is recorded. Current order status: ${order.status}.`;
  else answer=`The verified order status is ${order.status}. Total: ${order.total}.`;
  res.json({answer,order:{id:order._id,status:order.status,total:order.total,delayReason:order.delayReason||null},classification:order.delayReason||"UNKNOWN"});
}));
module.exports=router;
