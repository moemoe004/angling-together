const req = async (url, options) => {
  const res = await fetch(url, options);
  if (!res.ok) throw new Error(res.status);
  return { data: await res.json() };
};

export default {
  get: (url) => req(url),
  post: (url, body) => req(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
};
