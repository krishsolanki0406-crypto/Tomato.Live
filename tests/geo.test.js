const {distanceKm}=require("../src/utils/geo");
test("distance is zero for same point",()=>expect(distanceKm({lat:0,lng:0},{lat:0,lng:0})).toBe(0));
