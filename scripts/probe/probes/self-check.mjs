// Probe: the kit can see the checkout and run Node. Always cheap; proves the receipt path end to end.
export async function run(ctx) {
  const major = Number(process.versions.node.split('.')[0]);
  if (!ctx.identity?.commit) return { status: 'fail', code: 'NO_GIT_IDENTITY', metrics: { nodeMajor: major } };
  return { status: major >= 22 ? 'pass' : 'fail', code: major >= 22 ? 'OK' : 'NODE_TOO_OLD', metrics: { nodeMajor: major, dirty: !!ctx.identity.dirty } };
}
