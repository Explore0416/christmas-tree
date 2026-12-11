// 自定义域名反代：christmas.lightning-team.top -> christmas-tree-bub.pages.dev
// 同账号 Worker Custom Domain，稳定绑定，不受 Pages 部署影响
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    url.hostname = "christmas-tree-bub.pages.dev";
    const upstream = await fetch(new Request(url, request), {
      cf: { cacheEverything: false },
    });
    const headers = new Headers(upstream.headers);
    headers.set("access-control-allow-origin", "*");
    return new Response(upstream.body, {
      status: upstream.status,
      headers,
    });
  },
};
