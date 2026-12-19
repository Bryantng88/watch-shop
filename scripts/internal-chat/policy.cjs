/* eslint-disable @typescript-eslint/no-require-imports -- Standalone policy tests. */
const { buildSync } = require("esbuild"),
  vm = require("node:vm"),
  fs = require("node:fs"),
  assert = require("node:assert/strict"),
  path = require("node:path");
const root = path.resolve(__dirname, "../..");
const compiled = buildSync({
  entryPoints: [
    path.join(root, "src/domains/internal-chat/server/chat-access.ts"),
  ],
  bundle: true,
  platform: "node",
  format: "cjs",
  write: false,
}).outputFiles[0].text;
const modulePort = { exports: {} };
vm.runInNewContext(compiled, {
  module: modulePort,
  exports: modulePort.exports,
  require,
});
const { directChatKey, participantCanRead, assertChatConversation } =
  modulePort.exports;
assert.deepEqual(JSON.parse(JSON.stringify(directChatKey("b", "a"))), {
  key: "DIRECT:a:b",
  firstUserId: "a",
  secondUserId: "b",
});
assert.throws(() => directChatKey("a", "a"));
assert.equal(
  participantCanRead(
    { kind: "DIRECT", firstUserId: "a", secondUserId: "b" },
    "admin",
  ),
  false,
);
for (const [members, userId, expected] of [[['a'],'a',true],[['a'],'b',false],[[],'admin',false]]) {
 assert.equal(participantCanRead({kind:'COMMON',firstUserId:null,secondUserId:null,memberships:members.map(id=>({id:"m"+id,userId:id,leftAt:null,visibleAfterSequence:0n})),membershipConfigured:true},userId),expected);
}
const sw = fs.readFileSync(path.join(root, "public/ben-sw.js"), "utf8"),
  context = {
    self: {
      addEventListener() {},
      location: { origin: "https://vintic.test" },
    },
    URL,
    Promise,
  };
vm.createContext(context);
vm.runInContext(sw, context);
for (const [route, expected] of [
  ["/admin/personal-work?chat=a&chatMessage=b", "/admin/personal-work?chat=a&chatMessage=b"],
  ["/admin/personal-work?chat=a&view=list", "/admin/ben"],
  ["/admin/personal-work?chat=a&chat=a", "/admin/ben"],
  ["/admin/ben?chat=a&chatMessage=b", "/admin/ben?chat=a&chatMessage=b"],
  ["/admin/ben?chat=a&chat=a", "/admin/ben"],
  ["/admin/ben?chatMessage=b", "/admin/ben"],
  ["https://evil.test/admin/ben?chat=a", "/admin/ben"],
  ["/admin/ben?chat=../x", "/admin/ben"],
  [
    "/admin/personal-work?item=a&entry=b",
    "/admin/personal-work?view=list&item=a&entry=b",
  ],
])
  assert.equal(context.workNotificationRoute(route), expected);
(async () => {
  await assert.rejects(
    assertChatConversation(
      {
        user: { findFirst: async () => ({ id: "admin" }) },
        internalChatConversation: {
          findUnique: async () => ({
            kind: "DIRECT",
            firstUserId: "a",
            secondUserId: "b",
          }),
        },
      },
      "room",
      { id: "admin", roles: ["ADMIN"], permissions: [] },
    ),
  );
  console.log(
    "PASS pair identity, admin cannot bypass private chat, push deep-link allowlist and legacy work routes",
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
