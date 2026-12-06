ALTER TABLE notes ADD COLUMN owner_reply TEXT CHECK(owner_reply IS NULL OR length(owner_reply) <= 120);
