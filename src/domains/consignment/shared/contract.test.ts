import assert from "node:assert/strict";
import { test } from "node:test";
import {
  consignmentAmounts,
  termsSchema,
  createConsignmentSchema,
  readConsignment,
  agreedPriceSchema,
  commandSchema,
} from "./contract";
test("negotiated fee modes retain exact VND totals", () => {
  assert.deepEqual(
    consignmentAmounts(10000001, { mode: "PERCENT", value: 10 }),
    { saleAmount: 10000001, fee: 1000000, net: 9000001 },
  );
  assert.equal(
    consignmentAmounts(10000000, { mode: "FIXED", value: 1200000 }).net,
    8800000,
  );
  assert.equal(
    consignmentAmounts(10000000, { mode: "NET", value: 8500000 }).fee,
    1500000,
  );
  for (const mode of ["FIXED", "NET"] as const)
    assert.throws(() => consignmentAmounts(100, { mode, value: 101 }));
  assert.equal(
    termsSchema.safeParse({ mode: "PERCENT", value: 101 }).success,
    false,
  );
  assert.equal(
    termsSchema.safeParse({ mode: "FIXED", value: 0.5 }).success,
    false,
  );
  assert.equal(readConsignment({ direction: "OUT" }), null);
});
test("inbound requires a new watch identity; outbound requires an existing watch", () => {
  assert.equal(
    createConsignmentSchema.safeParse({
      requestId: "11111111-1111-4111-8111-111111111111",
      direction: "IN",
      vendorId: "v",
      terms: { mode: "NET", value: 0 },
    }).success,
    false,
  );
  assert.equal(
    createConsignmentSchema.safeParse({
      requestId: "11111111-1111-4111-8111-111111111111",
      direction: "OUT",
      vendorId: "v",
      terms: { mode: "FIXED", value: 0 },
    }).success,
    false,
  );
});

test("agreed consignment price is separate, validated and backward compatible",()=>{
 for(const value of [0,-1,0.5,Infinity,10000000000])assert.equal(agreedPriceSchema.safeParse(value).success,false);
 const legacy={version:1,direction:"OUT",status:"ACTIVE",terms:{mode:"PERCENT",value:10},productId:"watch"};
 assert.ok(readConsignment(legacy));assert.equal(readConsignment(legacy)?.agreedPrice,undefined);
 const doc=readConsignment({...legacy,agreedPrice:12000000});assert.equal(doc?.agreedPrice,12000000);
 assert.deepEqual(consignmentAmounts(10000000,doc!.terms),{saleAmount:10000000,fee:1000000,net:9000000});
 const command={id:"doc",expectedVersion:"version",action:"TERMS",terms:legacy.terms,agreedPrice:11000000};
 assert.equal(commandSchema.safeParse(command).success,true);
 assert.equal(commandSchema.safeParse({...command,action:"SALE"}).success,false);
 const create={requestId:"11111111-1111-4111-8111-111111111111",direction:"OUT",productId:"watch",vendorId:"vendor",terms:legacy.terms};
 assert.equal(createConsignmentSchema.parse({...create,agreedPrice:12000000}).agreedPrice,12000000);
 assert.equal(createConsignmentSchema.safeParse({...create,agreedPrice:-1}).success,false);
 assert.equal(createConsignmentSchema.safeParse(create).success,true,"cached older clients can still save a legacy draft");
});
