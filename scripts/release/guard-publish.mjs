// `prepublishOnly` of every package. The wrappers depend on "dxf-interaction": "workspace:^";
// only pnpm rewrites it to a real range, npm would publish a package that cannot be installed.
const agent = process.env.npm_config_user_agent ?? "";
if (!agent.startsWith("pnpm/")) {
  console.error("Publish with `pnpm publish`, not npm: npm does not rewrite workspace: ranges.");
  process.exit(1);
}
