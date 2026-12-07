-- Revamp phase 1: the app keeps only the portfolio (plus market metrics, added later).
-- Social feed, follows, public profiles/sharing, blog and landing reviews are removed.
-- CASCADE drops the foreign keys between these tables and to "User".

-- DropTable
DROP TABLE IF EXISTS "PostLike" CASCADE;
DROP TABLE IF EXISTS "PostComment" CASCADE;
DROP TABLE IF EXISTS "PostTrade" CASCADE;
DROP TABLE IF EXISTS "Post" CASCADE;
DROP TABLE IF EXISTS "Follow" CASCADE;
DROP TABLE IF EXISTS "UserProfile" CASCADE;
DROP TABLE IF EXISTS "BlogPost" CASCADE;
DROP TABLE IF EXISTS "Review" CASCADE;
