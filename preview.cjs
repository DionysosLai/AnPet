// 只打包、提供游戏页面。手机访问时不暴露仓库文件或存档。
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { networkInterfaces } = require('node:os');
const { createServer } = require('node:http');
const read = (file) => readFileSync(join(__dirname, file), 'utf8');
const logo = 'data:image/svg+xml;base64,' + Buffer.from(read('logo.svg')).toString('base64');
const license = read('vendor/three.LICENSE.txt');
const page = read('index.html')
  .replace(/<link rel="stylesheet" href="style.css"\s*\/?>/, () => '<style>' + read('style.css') + '</style>')
  .replace(/<script src="([^"]+)"><\/script>/g, (_, src) => {
    const js = read(src)
      .replaceAll('logo.svg', logo)
      .replace(/<\/script/gi, '<\\/script');
    return '<script>\n' + (src === 'vendor/three.min.js' ? '/* ' + license + ' */\n' : '') + js + '\n</script>';
  });
if (process.argv[2] === '--build') {
  const target = process.argv[3] || 'AnPet.html';
  writeFileSync(target, page);
  console.log('已生成 ' + target);
} else {
  const port = Number(process.env.PORT || 8080);
  const host = process.argv[2] === '--local' ? '127.0.0.1' : '0.0.0.0';
  const server = createServer((req, res) => {
    if (!['/', '/index.html'].includes(req.url) || !['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(page);
  });
  server.on('error', (error) => {
    console.error(error.code === 'EADDRINUSE' ? '端口已占用。可改用 PORT=8090 node preview.cjs' : error.message);
    process.exitCode = 1;
  });
  server.listen(port, host, () => {
    console.log('电脑打开 http://127.0.0.1:' + port);
    if (host === '0.0.0.0') {
      for (const item of Object.values(networkInterfaces()).flat()) {
        if (item.family === 'IPv4' && !item.internal)
          console.log('同一网络的手机可试 http://' + item.address + ':' + port);
      }
    }
    console.log('按 Control+C 停止预览。');
  });
}
