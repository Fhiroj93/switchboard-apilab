import type { Failure, FailureKind } from "./types";

/** Why a call got no answer, in plain words, and what to do about it. All of these sentences live here. */

const make = (kind: FailureKind, title: string, message: string, canRelay = false): Failure => ({ kind, title, message, canRelay });

export const stopped = () => make("stopped", "You hung up", "The call was stopped before an answer came.");

export const timedOut = (seconds: number, canRelay: boolean) => make("timeout", "Nobody picked up", `We let it ring for ${seconds} seconds. The server may be asleep, overloaded or very slow. Try again in a moment.`, canRelay);

export const offline = () => make("offline", "You are offline", "Your device has no connection right now. Calls to the practice API need one too.");

export const insecure = (host: string) =>
  make("insecure", "Browsers do not allow this call", `This page is secure (https), but ${host} starts with http. A secure page may not call an unprotected address. Try the same address with https, or use the relay.`, true);

export const blocked = (host: string) =>
  make(
    "blocked",
    "This API does not take calls from web pages",
    `${host} is there, but your browser kept its answer from this page. An API has to allow web pages with a header, and this one does not, or not for this method or one of your headers. The rule is called CORS. Your own programs, cURL and our relay can call it.`,
    true,
  );

export const unreachable = (host: string) => make("unreachable", "We cannot find this server", `Nobody answers at ${host}. Check the spelling of the address. If it is right, the server may be switched off.`, true);

export const local = (origin: string) =>
  make(
    "local",
    "Your own computer did not answer",
    `Three things to check. Is your server running? Did your browser ask for permission to reach your local network, and did you allow it? Does your server send the header Access-Control-Allow-Origin: ${origin}? The relay cannot help here, because it cannot see your computer.`,
  );

/** What the relay could not do. The codes come from lib/server/safe-fetch.ts and the route itself. */
export function fromRelay(code: string, host: string, message: string): Failure {
  switch (code) {
    case "invalid-url":
      return make("refused", "The relay cannot call this address", "It takes public addresses with http or https on the usual ports 80 and 443, without a login inside the address.");
    case "blocked-address":
      return make("private", "The relay does not go there", `${host} is part of a private network. The relay reaches public addresses only. For a server on your own computer, choose the way straight from your browser.`);
    case "not-found":
      return make("unreachable", "We cannot find this server", `There is no server with the name ${host}. Check the spelling.`);
    case "refused":
      return make("unreachable", "The server hung up", `${host} exists but refused the connection. It may be switched off, or it does not talk to programs like the relay.`);
    case "timeout":
      return make("timeout", "Nobody picked up", "The relay let it ring for 25 seconds. The server may be asleep or overloaded.");
    case "certificate":
      return make("certificate", "The secure line failed", `The certificate of ${host} is not valid, so nobody can be sure who is answering. The owner has to renew it.`);
    case "too-many-redirects":
      return make("loop", "We were sent in circles", "The server kept passing the call on and never answered it.");
    case "busy":
      return make("busy", "The relay needs a break", message);
    case "too-big":
      return make("too-big", "Too much for the relay", message);
    default:
      return make("relay", "The relay did not get through", message || "Something went wrong on the way. Try it again.");
  }
}
