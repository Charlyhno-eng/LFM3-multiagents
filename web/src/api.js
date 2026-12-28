export async function post(url, body, signal) {
  const r = await fetch("/api/" + url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!r.ok) throw new Error((await r.json()).error || "Server error");
  return r;
}
export async function stream(body, signal, update) {
  const r = await post("run", body, signal);
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) throw new Error("Connection interrupted.");
    const lines = (buffer + value).split("\n");
    buffer = lines.pop();
    for (const line of lines) {
      const data = JSON.parse(line);
      if (data.error) throw new Error(data.error);
      if (data.warning) update(data);
      if (data.team) return data.team;
      update(data);
    }
  }
}
