const http = require('http');
const fs = require('fs');
const path = require('path');

const buildDir = path.join(__dirname, '..', 'build');
const port = process.env.PORT || 3000;

function sendFile(res, filePath, contentType) {
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer((req, res) => {
  try {
    const reqPath = decodeURIComponent(new URL(req.url, `http://localhost`).pathname);
    let filePath = path.join(buildDir, reqPath);

    // Prevent path traversal
    if (!filePath.startsWith(buildDir)) {
      res.writeHead(400);
      return res.end('Bad request');
    }

    fs.stat(filePath, (err, stats) => {
      if (!err && stats.isFile()) {
        // serve the file with a simple content-type map
        const ext = path.extname(filePath).toLowerCase();
        const map = {
          '.html': 'text/html; charset=utf-8',
          '.js': 'application/javascript; charset=utf-8',
          '.css': 'text/css; charset=utf-8',
          '.json': 'application/json; charset=utf-8',
          '.png': 'image/png',
          '.jpg': 'image/jpeg',
          '.svg': 'image/svg+xml',
          '.ico': 'image/x-icon',
        };
        const contentType = map[ext] || 'application/octet-stream';
        res.writeHead(200, { 'Content-Type': contentType });
        sendFile(res, filePath, contentType);
      } else {
        // fallback to index.html for SPA routes
        const indexPath = path.join(buildDir, 'index.html');
        fs.stat(indexPath, (ie, istats) => {
          if (ie || !istats.isFile()) {
            res.writeHead(404);
            return res.end('Not found');
          }
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          sendFile(res, indexPath, 'text/html');
        });
      }
    });
  } catch (e) {
    res.writeHead(500);
    res.end('Server error');
  }
});

server.listen(port, () => {
  console.log(`Serving build from ${buildDir} at http://localhost:${port}`);
});
