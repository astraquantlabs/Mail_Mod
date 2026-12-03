import { describe, expect, test } from "bun:test";
import { validateStaffRoleSelection } from "../src/modules/modmail/access-policy";
describe("modmail staff role safety", () => {
 test("rejects missing roles", () => expect(validateStaffRoleSelection(null, "everyone")).toBe("missing"));
 test("rejects @everyone to prevent public ticket access", () => expect(validateStaffRoleSelection({id:"everyone",managed:false}, "everyone")).toBe("everyone"));
 test("rejects managed integration roles", () => expect(validateStaffRoleSelection({id:"role-1",managed:true}, "everyone")).toBe("managed"));
 test("accepts an ordinary assignable staff role", () => expect(validateStaffRoleSelection({id:"role-2",managed:false}, "everyone")).toBe(null));
});
