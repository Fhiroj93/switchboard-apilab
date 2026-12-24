# Switchboard

Send an API request and watch it connect. A cord flies into the board, the lamp rings, the flaps turn to the status, and the answer comes out on paper with an explanation in plain words. A light tool for trying an API, and a friendly place to learn how APIs work.

**Try it: [switchboard-apilab.vercel.app](https://switchboard-apilab.vercel.app)**. It is free and needs no account.

| Light | Dark |
| --- | --- |
| ![Switchboard in light mode](docs/light.png) | ![Switchboard in dark mode](docs/dark.png) |

## What it does

- **Every kind of call.** GET, POST, PUT, PATCH, DELETE, HEAD and OPTIONS, with query, headers, authentication (bearer token, login, API key) and a body (JSON, form data with files, URL-encoded, text).
- **Answers you can read.** Status with its meaning and what to do next, time, size, headers with explanations, pretty or raw body, copy and save.
- **Mistakes found early.** The JSON editor names the line and the reason before you send.
- **Code that runs.** The request as cURL (Mac, Linux and Windows), fetch, axios and Python. Paste a cURL command into the address field to go the other way.
- **History.** Your last 60 calls, in your browser only, without secrets.
- **A practice API.** Books you can list, add, change and remove, a door that needs a token, a slow line, a busy line, and every status code. Nothing you send is kept.
- **Six short lessons** with real calls. They look at what you sent and say what to change.
- **A telephone dial for status codes.** Dial 429, read what it means, and then get one for real.

## How it works

Calls go **straight from your browser** to the API. Our server never sees them. Some APIs do not accept calls from web pages, a rule of browsers called CORS. Then Switchboard says so and offers its **relay**, a small program on the server that passes the call on. It is never used unless you choose it.

The relay is built so that it cannot be misused:

- It reaches public addresses only. The name is looked up once, every address behind it is checked, and the connection goes to exactly that address. Each redirect is checked again.
- It works for the Switchboard page only, takes 30 calls a minute from each visitor, carries up to 1 MB there and 4 MB back, and gives up after 25 seconds.
- It never passes on cookies, and it forgets tokens and other headers when an API sends it on to another site.
- It writes nothing down.

An answer is always shown as text or as a picture. A web page inside an answer is never opened, so nothing in it can run.

## Privacy

No cookies, no accounts, no tracking. Tokens, passwords and cookies are taken out before a call goes into the history or into a link. The [privacy page](https://switchboard-apilab.vercel.app/privacy) has the details.

## Run it on your computer

You need [Node.js 22 or newer](https://nodejs.org) and [pnpm](https://pnpm.io/installation).

```bash
git clone https://github.com/Fhiroj93/switchboard-apilab.git
cd switchboard-apilab
pnpm install
pnpm dev
```

Open http://localhost:3000. There are no keys and no settings.

## Put it online

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/Fhiroj93/switchboard-apilab)

The limits of the relay are counted in the memory of each server. If many people use your copy, add a limit in the firewall of your host as well. Vercel's free plan includes one such rule:

```bash
vercel firewall rules add "Relay limit per visitor" --condition '{"type":"path","op":"pre","value":"/api/relay"}' --action rate_limit --rate-limit-window 60 --rate-limit-requests 40 --yes
vercel firewall publish
```

The number is a little higher than the 30 calls the relay itself allows, so most people see the relay's own message, which says how long to wait.

## Where things are

| Folder | What is in it |
| --- | --- |
| `src/lib/request` | The request: address, query, secrets, links |
| `src/lib/call` | Calling, straight or through the relay, and why a call failed |
| `src/lib/server` | The relay and its safety checks |
| `src/lib/practice` | The practice API |
| `src/lib/code`, `src/lib/curl` | Writing code, and reading cURL commands |
| `src/lib/motion`, `src/lib/dial` | The cord, the flaps and the dial |
| `src/data` | Status codes, headers, books, lines and lessons |
| `src/components` | What you see |
| `tests`, `e2e` | Unit tests and browser tests |

`pnpm check` runs the linter, the types, the unit tests and a build. The unit tests also run the generated code with the curl, Node and Python on your computer and compare what arrives. `pnpm e2e` runs the browser tests after a build.

## Help out

First pull requests are welcome. [ROADMAP.md](ROADMAP.md) lists small and big steps, and [CONTRIBUTING.md](CONTRIBUTING.md) says how to start.

## Licence and author

[MIT](LICENSE). Made by [Fhiroj Shaik](https://github.com/Fhiroj93), who teaches beginners to build with AI: [free courses](https://learn-with-fhiroj-courses.netlify.app/), [YouTube](https://www.youtube.com/@lwf_123f), [Instagram](https://www.instagram.com/learn.with.fhiroj/).
