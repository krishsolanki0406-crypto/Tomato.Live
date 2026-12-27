require("dotenv").config();
const base=process.env.API_URL||"http://localhost:3008";
(async()=>{
 const actors=await fetch(`${base}/api/eval/actors`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({riders:100,restaurants:1,customers:200,near:{lat:22.7196,lng:75.8577},rider_capacity:2})}).then(r=>r.json());
 console.log("Created actors:",actors.riders?.length,actors.customers?.length);
 console.log("Use the returned actor tokens to create paid orders and send moving location pings.");
})().catch(console.error);
