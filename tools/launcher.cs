using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading;

// 奶蛙突击 · 本地离线启动器（零依赖、免管理员）
// 用 TcpListener 手写极简 HTTP/1.1 响应，避免 HttpListener 需要的 urlacl 预约。
// 双击 → 起 http://127.0.0.1:4173/ → 自动开浏览器；关掉黑窗口即停服务。
internal static class Launcher
{
    private const int Port = 4173;
    private static string _root;

    private static void Main()
    {
        _root = AppDomain.CurrentDomain.BaseDirectory;
        // 优先用构建产物 dist：app 根目录下的 index.html 是 Vite 的源码模板，
        // 它引用 /src/main.js，静态服务器下必然 404。
        string built = Path.Combine(_root, "dist");
        if (File.Exists(Path.Combine(built, "index.html"))) _root = built;
        if (!File.Exists(Path.Combine(_root, "index.html")))
        {
            Console.WriteLine("找不到 index.html：请把本程序放在 dist 目录（或 app 根目录）里再运行。");
            Pause();
            return;
        }

        TcpListener server;
        try
        {
            server = new TcpListener(IPAddress.Loopback, Port);
            server.Start();
        }
        catch (Exception e)
        {
            Console.WriteLine("端口 " + Port + " 起不来：" + e.Message);
            Pause();
            return;
        }

        Console.Title = "奶蛙突击 · 本地服务";
        Console.WriteLine("游戏目录：" + _root);
        Console.WriteLine("地址：    http://127.0.0.1:" + Port + "/");
        Console.WriteLine("保持本窗口开着；关掉它就停止服务。");
        Console.WriteLine();

        string url = "http://127.0.0.1:" + Port + "/";
        try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); }
        catch { Console.WriteLine("自动打开浏览器失败，请手动访问上面的地址。"); }

        while (true)
        {
            TcpClient client;
            try { client = server.AcceptTcpClient(); }
            catch { break; }
            ThreadPool.QueueUserWorkItem(delegate (object state) { Serve((TcpClient)state); }, client);
        }
    }

    private static void Serve(TcpClient client)
    {
        try
        {
            client.NoDelay = true;
            using (NetworkStream ns = client.GetStream())
            {
                ns.ReadTimeout = 5000;
                string head = ReadHeaders(ns);
                if (string.IsNullOrEmpty(head)) return;

                string line = head.Split('\n')[0].Trim();
                string[] parts = line.Split(' ');
                string path = parts.Length > 1 ? parts[1] : "/";
                int q = path.IndexOf('?');
                if (q >= 0) path = path.Substring(0, q);
                path = Uri.UnescapeDataString(path).TrimStart('/');
                if (path.Length == 0) path = "index.html";

                string full = Path.GetFullPath(Path.Combine(_root, path.Replace('/', Path.DirectorySeparatorChar)));
                if (!full.StartsWith(_root, StringComparison.OrdinalIgnoreCase) || !File.Exists(full))
                {
                    Write(ns, 404, "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("404 Not Found"), "no-store");
                    return;
                }

                byte[] data = File.ReadAllBytes(full);
                string cache = path == "index.html" ? "no-store" : "public, max-age=604800";
                Write(ns, 200, Mime(Path.GetExtension(full)), data, cache);
            }
        }
        catch { }
        finally { try { client.Close(); } catch { } }
    }

    private static string ReadHeaders(NetworkStream ns)
    {
        MemoryStream buf = new MemoryStream();
        byte[] one = new byte[1];
        while (buf.Length < 8192)
        {
            int n;
            try { n = ns.Read(one, 0, 1); } catch { break; }
            if (n <= 0) break;
            buf.WriteByte(one[0]);
            if (buf.Length >= 4)
            {
                byte[] a = buf.GetBuffer();
                int i = (int)buf.Length;
                if (a[i - 1] == '\n' && a[i - 2] == '\r' && a[i - 3] == '\n' && a[i - 4] == '\r') break;
            }
        }
        return Encoding.ASCII.GetString(buf.ToArray());
    }

    private static void Write(NetworkStream ns, int code, string mime, byte[] body, string cache)
    {
        string head =
            "HTTP/1.1 " + code + (code == 200 ? " OK" : " Not Found") + "\r\n" +
            "Content-Type: " + mime + "\r\n" +
            "Content-Length: " + body.Length + "\r\n" +
            "Cache-Control: " + cache + "\r\n" +
            "Access-Control-Allow-Origin: *\r\n" +
            "Connection: close\r\n\r\n";
        byte[] hb = Encoding.ASCII.GetBytes(head);
        ns.Write(hb, 0, hb.Length);
        if (body.Length > 0) ns.Write(body, 0, body.Length);
        ns.Flush();
    }

    private static string Mime(string ext)
    {
        switch ((ext ?? "").ToLowerInvariant())
        {
            case ".html": return "text/html; charset=utf-8";
            case ".js": return "text/javascript; charset=utf-8";
            case ".mjs": return "text/javascript; charset=utf-8";
            case ".css": return "text/css; charset=utf-8";
            case ".json": return "application/json; charset=utf-8";
            case ".glb": return "model/gltf-binary";
            case ".gltf": return "model/gltf+json";
            case ".woff2": return "font/woff2";
            case ".woff": return "font/woff";
            case ".png": return "image/png";
            case ".jpg": return "image/jpeg";
            case ".jpeg": return "image/jpeg";
            case ".webp": return "image/webp";
            case ".svg": return "image/svg+xml";
            case ".ico": return "image/x-icon";
            case ".wasm": return "application/wasm";
            case ".mp3": return "audio/mpeg";
            case ".ogg": return "audio/ogg";
            default: return "application/octet-stream";
        }
    }

    private static void Pause()
    {
        Console.WriteLine("按任意键退出…");
        try { Console.ReadKey(true); } catch { }
    }
}
