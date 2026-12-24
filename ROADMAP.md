# What comes next

Version 1 makes one call at a time and explains it. These steps were left out on purpose, so that the first version stays small. If you want to build one, open an issue first.

## Good first issues

- **One more line on the board.** Add a friendly public API to `src/data/lines.ts`. It has to work without a key and allow calls from web pages.
- **More headers explained.** Add them to `src/data/headers.ts`, one short sentence each.
- **A seventh lesson.** Lessons are plain data in `src/data/lessons.ts`. Caching with `ETag` and `If-None-Match` would be a good one.

## Bigger steps

- **Collections.** Save requests under a name, put them into folders, and export them as a file.
- **Variables.** Write `{{host}}` or `{{token}}` in a request and fill them in one place.
- **Import from Postman and OpenAPI.** Turn a collection or an API description into ready requests.
- **Checks.** Say what an answer should look like, and see at once when it does not.
- **Two answers side by side.** Show what changed between two calls.
- **GraphQL.** A body with a query, variables and the fields that the API offers.
