import {describe,it,expect} from "vitest";
// Permission policy tested independently of cookie/database adapters.
import { canModerateRole } from "./permissions";
describe("moderation permissions",()=>{it("blocks ordinary members",()=>expect(canModerateRole("MEMBER")).toBe(false));it("allows moderators and admins",()=>{expect(canModerateRole("MODERATOR")).toBe(true);expect(canModerateRole("ADMIN")).toBe(true)})});
