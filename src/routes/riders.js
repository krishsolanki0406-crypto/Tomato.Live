const router=require("express").Router();
const Joi=require("joi");
const Rider=require("../models/Rider");
const Offer=require("../models/Offer");
const {auth,allow}=require("../middleware/auth");
const wrap=require("../utils/async");
const {updateLocation}=require("../services/locationService");
const {acceptOffer}=require("../services/dispatchService");
const {broadcastOrder}=require("../services/realtime");
router.use(auth);
router.post("/:id/location",allow("rider","admin"),wrap(async(req,res)=>{
  const rider=await Rider.findOne({_id:req.params.id,...(req.user.role==="rider"?{user:req.user._id}:{})}); if(!rider) throw Object.assign(new Error("Rider not found"),{status:404});
  const {error,value}=Joi.object({lat:Joi.number().min(-90).max(90).required(),lng:Joi.number().min(-180).max(180).required()}).validate(req.body); if(error) throw Object.assign(new Error(error.message),{status:400});
  const location=await updateLocation(rider._id,value.lat,value.lng);
  const active=await require("../models/Order").find({rider:rider._id,status:{$in:["READY","PICKED_UP"]}}).select("_id");
  active.forEach(o=>broadcastOrder(o._id,{type:"location",riderId:String(rider._id),location,etaMinutes:5}));
  res.json({success:true,location});
}));
router.get("/:id/offers",allow("rider","admin"),wrap(async(req,res)=>{
  const rider=await Rider.findOne({_id:req.params.id,...(req.user.role==="rider"?{user:req.user._id}:{})}); if(!rider) throw Object.assign(new Error("Rider not found"),{status:404});
  const offers=await Offer.find({rider:rider._id,status:"PENDING",expiresAt:{$gt:new Date()}}).select("_id order");
  res.json({offers:offers.map(o=>({offer_id:String(o._id),order_id:String(o.order)}))});
}));
router.post("/:id/offers/:offerId/accept",allow("rider"),wrap(async(req,res)=>{
  const rider=await Rider.findOne({user:req.user._id,_id:req.params.id}); if(!rider) throw Object.assign(new Error("Rider not found"),{status:404});
  const order=await acceptOffer(req.params.offerId,req.user._id);
  broadcastOrder(order._id,{type:"assigned",riderId:String(rider._id)});
  res.json({id:order._id,status:order.status,riderId:rider._id});
}));
module.exports=router;
