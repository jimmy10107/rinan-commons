ALTER TABLE library_passport_stamps ADD COLUMN recipe_json TEXT CHECK(recipe_json IS NULL OR (length(recipe_json)<=128 AND json_valid(recipe_json)));
