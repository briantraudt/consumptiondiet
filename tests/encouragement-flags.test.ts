import { describe, expect, it } from "vitest";
import { encouragementFlag } from "@/lib/encouragement-flags";
describe("engagement signals",()=>{
  it("does not flag new participants or today's incomplete check-in",()=>{
    expect(encouragementFlag(1,[])).toBeNull();
    expect(encouragementFlag(5,[{day_number:4,won:true},{day_number:5,won:false}])).toBeNull();
  });
  it("flags an off-plan day or two missing check-ins",()=>{
    expect(encouragementFlag(5,[{day_number:4,won:false}])).toBe("Recent off-plan day");
    expect(encouragementFlag(5,[{day_number:2,won:true}])).toBe("Two or more missed check-ins");
    expect(encouragementFlag(2,[])).toBeNull();
  });
});
