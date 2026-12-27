const router=require("express").Router();
const bcrypt=require("bcryptjs");
const User=require("../models/User");
const Rider=require("../models/Rider");
const Restaurant=require("../models/Restaurant");
const {updateLocation}=require("../services/locationService");
const wrap=require("../utils/async");
router.post("/actors",wrap(async(req,res)=>{
  if(process.env.EVAL_ACTORS_ENABLED!=="true") throw Object.assign(new Error("Evaluation hooks disabled"),{status:404});
  const {riders=0,restaurants=0,customers=0,near={lat:22.7196,lng:75.8577},rider_capacity=2}=req.body||{};
  for(const n of [riders,restaurants,customers]) if(!Number.isInteger(n)||n<0||n>500) throw Object.assign(new Error("Actor counts must be integers between 0 and 500"),{status:400});
  const create=async(role,i)=>{
    const email=`eval_${role}_${Date.now()}_${i}@tomato.test`;
    const user=await User.create({name:`Eval ${role} ${i}`,email,password:await bcrypt.hash("EvalPassword123!",8),role});
    const token=require("jsonwebtoken").sign({id:user._id},process.env.JWT_SECRET,{expiresIn:"7d"});
    if(role==="rider"){const r=await Rider.create({user:user._id,capacity:rider_capacity,online:true,lastPingAt:new Date(),location:near}); await updateLocation(r._id,near.lat+(i*0.0001),near.lng+(i*0.0001)); return {id:String(r._id),token,capacity:r.capacity};}
    if(role==="restaurant"){const x=await Restaurant.create({user:user._id,name:user.name,location:near});return {id:String(x._id),token};}
    return {id:String(user._id),token};
  };
  const out={riders:[],restaurants:[],customers:[]};
  for(let i=0;i<riders;i++)out.riders.push(await create("rider",i));
  for(let i=0;i<restaurants;i++)out.restaurants.push(await create("restaurant",i));
  for(let i=0;i<customers;i++)out.customers.push(await create("customer",i));
  res.status(201).json(out);
}));
module.exports=router;
