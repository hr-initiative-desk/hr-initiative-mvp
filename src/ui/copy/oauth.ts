// Words for the sign-in consent page that Claude on the web, ChatGPT and other MCP apps open (/oauth/authorize). No dashes.
export const oauth = {
  metaTitle: "Connect an app to your desk",
  brand: "HR Initiative Desk",
  title: "Connect an app to your desk",
  asks: (name: string) => `${name} wants to connect to HR Initiative Desk as you.`,
  sendsTo: (host: string) => `After you answer, you go back to ${host}.`,
  checking: "Checking the request",
  bad: "This connection request is not valid. Start again from the app you were connecting.",
  signInFirst: "Sign in to your desk to answer this request.",
  signIn: "Sign in",
  notReady: "Sign in is not set up on this server, so apps cannot connect here.",
  scope: "What it may do",
  scopes: {
    read: { label: "Read only", hint: "Your commitments, search, what is waiting on you, the Monday brief." },
    propose: { label: "Read and propose", hint: "Also turn notes or a message into proposals that wait for your yes." },
  },
  never: [
    "It never sees sealed cards, not even yours.",
    "It cannot approve, reject, seal, assign or send anything.",
    "It never rates or ranks people.",
    "You can revoke it any time in Settings, Connect Claude or ChatGPT.",
  ],
  allow: "Allow",
  allowing: "Connecting",
  deny: "Deny",
  failed: "That did not work. Try again, or start again from the app.",
  done: "Done. You can close this tab if the app did not open.",
} as const;
