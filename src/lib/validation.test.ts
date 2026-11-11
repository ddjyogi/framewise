import { describe,it,expect } from "vitest";
import { ratingSchema,reviewSchema,signupSchema } from "./validation";
describe("domain validation",()=>{
 it("accepts ratings 1 through 10",()=>{expect(ratingSchema.parse(1)).toBe(1);expect(ratingSchema.parse(10)).toBe(10)});
 it("rejects out-of-range ratings",()=>{expect(ratingSchema.safeParse(0).success).toBe(false);expect(ratingSchema.safeParse(11).success).toBe(false)});
 it("rejects short reviews",()=>{expect(reviewSchema.safeParse({body:"Too short",containsSpoilers:false}).success).toBe(false)});
 it("normalizes email and handle",()=>{const x=signupSchema.parse({email:"TEST@EXAMPLE.COM",handle:"FilmFan",password:"secure-password-123"});expect(x.email).toBe("test@example.com");expect(x.handle).toBe("filmfan")});
});
