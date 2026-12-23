const http = require("node:http");

const server = http.createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ status: "ok", service: "devops-demo" }));
    return;
  }

  res.writeHead(200, { "content-type": "text/plain" });
  res.end("Hello from the CI/CD and Kubernetes portfolio project!\n");
});

const port = Number(process.env.PORT || 3000);
server.listen(port, "0.0.0.0", () => {
  console.log(`Application listening on port ${port}`);
});
