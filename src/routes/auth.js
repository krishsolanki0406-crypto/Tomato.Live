const router = require("express").Router();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const Joi = require("joi");
const User = require("../models/User");
const Rider = require("../models/Rider");
const Restaurant = require("../models/Restaurant");
const wrap = require("../utils/async");
const { auth } = require("../middleware/auth");
router.post("/register", wrap(async (req,res) => {
  const schema = Joi.object({ name:Joi.string().min(2).required(), email:Joi.string().email().required(), password:Joi.string().min(8).required(), role:Joi.string().valid("customer","restaurant","rider").required(), capacity:Joi.number().integer().min(1).max(10).default(2), lat:Joi.number(), lng:Joi.number() });
  const { error, value } = schema.validate(req.body); if(error) throw Object.assign(new Error(error.message),{status:400});
  const password = await bcrypt.hash(value.password, 12);
  const user = await User.create({ name:value.name, email:value.email, password, role:value.role });
  if(value.role==="rider") await Rider.create({ user:user._id, capacity:value.capacity, ...(value.lat!==undefined?{location:{lat:value.lat,lng:value.lng},online:true,lastPingAt:new Date()}:{}) });
  if(value.role==="restaurant") await Restaurant.create({ user:user._id, name:value.name, ...(value.lat!==undefined?{location:{lat:value.lat,lng:value.lng}}:{}) });
  res.status(201).json({ user:{id:user._id,name:user.name,email:user.email,role:user.role}, token:jwt.sign({id:user._id},process.env.JWT_SECRET,{expiresIn:process.env.JWT_EXPIRES_IN||"7d"}) });
}));
router.post("/login", wrap(async (req,res) => {
  const user = await User.findOne({email:String(req.body.email||"").toLowerCase()}).select("+password");
  if(!user || !(await bcrypt.compare(req.body.password||"",user.password))) throw Object.assign(new Error("Invalid email or password"),{status:401,code:"INVALID_CREDENTIALS"});
  res.json({ user:{id:user._id,name:user.name,email:user.email,role:user.role}, token:jwt.sign({id:user._id},process.env.JWT_SECRET,{expiresIn:process.env.JWT_EXPIRES_IN||"7d"}) });
}));
router.get("/me",auth,(req,res)=>res.json({id:req.user._id,name:req.user.name,email:req.user.email,role:req.user.role}));
module.exports=router;
