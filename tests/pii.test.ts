import { describe, expect, it } from "vitest";
import { redactPii } from "../src/lib/pii";

describe("redactPii", () => {
  it("masks a 10-digit mobile number", () => {
    const r = redactPii("call me on 98765 43210 please");
    expect(r.text).toBe("call me on [PHONE] please");
    expect(r.counts.phone).toBe(1);
  });

  it("masks a number with +91 prefix as one phone, not an ID", () => {
    const r = redactPii("+91 9876543210");
    expect(r.text).toBe("[PHONE]");
    expect(r.counts).toEqual({ email: 0, phone: 1, idNumber: 0 });
  });

  it("masks emails", () => {
    const r = redactPii("mail ravi@example.com now");
    expect(r.text).toBe("mail [EMAIL] now");
    expect(r.counts.email).toBe(1);
  });

  it("masks 12-digit ID numbers grouped 4-4-4", () => {
    const r = redactPii("id 2345 6789 0123");
    expect(r.text).toBe("id [ID]");
    expect(r.counts.idNumber).toBe(1);
  });

  it("does not touch counts of people or the emergency number 112", () => {
    const text = "4 log fase hain, 112 pe call kiya, 12 din se paani";
    const r = redactPii(text);
    expect(r.text).toBe(text);
    expect(r.counts).toEqual({ email: 0, phone: 0, idNumber: 0 });
  });
});
