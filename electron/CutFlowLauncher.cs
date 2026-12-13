using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Threading;
using System.Windows.Forms;

namespace CutFlowLauncher
{
    static class Program
    {
        static int FindFreePort(int startPort)
        {
            for (int p = startPort; p < startPort + 100; p++)
            {
                TcpListener l = null;
                try
                {
                    l = new TcpListener(IPAddress.Loopback, p);
                    l.Start();
                    return p;
                }
                catch { }
                finally
                {
                    if (l != null) try { l.Stop(); } catch { }
                }
            }
            return startPort;
        }

        static string FindBrowser()
        {
            string[] candidates = new[]
            {
                @"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
                @"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
                @"C:\Program Files\Google\Chrome\Application\chrome.exe",
                @"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"
            };
            foreach (var c in candidates)
            {
                if (File.Exists(c)) return c;
            }
            return null;
        }

        static string FindNode()
        {
            string[] candidates = new[]
            {
                @"C:\Program Files\nodejs\node.exe",
                @"C:\Program Files (x86)\nodejs\node.exe"
            };
            foreach (var c in candidates)
            {
                if (File.Exists(c)) return c;
            }
            return "node";
        }

        [STAThread]
        static void Main()
        {
            string baseDir = AppDomain.CurrentDomain.BaseDirectory;
            string serverEntry = Path.Combine(baseDir, "dist-server", "server.mjs");
            if (!File.Exists(serverEntry))
            {
                string fallbackDir = @"F:\Project\cutflow-ai";
                string fallbackEntry = Path.Combine(fallbackDir, "dist-server", "server.mjs");
                if (File.Exists(fallbackEntry))
                {
                    baseDir = fallbackDir;
                    serverEntry = fallbackEntry;
                }
                else
                {
                    MessageBox.Show("dist-server\\server.mjs not found in:\n" + baseDir, "CutFlow AI", MessageBoxButtons.OK, MessageBoxIcon.Error);
                    return;
                }
            }

            int port = FindFreePort(3456);
            string url = "http://127.0.0.1:" + port;

            var nodePsi = new ProcessStartInfo
            {
                FileName = FindNode(),
                Arguments = "\"" + serverEntry + "\"",
                WorkingDirectory = baseDir,
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardError = true
            };
            nodePsi.EnvironmentVariables["NODE_ENV"] = "production";
            nodePsi.EnvironmentVariables["PORT"] = port.ToString();

            Process nodeProc = null;
            try
            {
                nodeProc = Process.Start(nodePsi);
            }
            catch (Exception ex)
            {
                MessageBox.Show("Failed to start Node.js:\n" + ex.Message, "CutFlow AI", MessageBoxButtons.OK, MessageBoxIcon.Error);
                return;
            }

            // Wait for server health endpoint (bypassing system proxy for 127.0.0.1)
            bool ready = false;
            using (var wc = new WebClient())
            {
                wc.Proxy = null;
                for (int i = 0; i < 40; i++)
                {
                    if (nodeProc.HasExited) break;
                    try
                    {
                        string resp = wc.DownloadString(url + "/api/health");
                        if (!string.IsNullOrEmpty(resp)) { ready = true; break; }
                    }
                    catch { }
                    Thread.Sleep(250);
                }
            }

            if (!ready)
            {
                string errText = "";
                try { if (nodeProc != null && nodeProc.HasExited) errText = "\n\n" + nodeProc.StandardError.ReadToEnd(); } catch { }
                try { if (nodeProc != null && !nodeProc.HasExited) nodeProc.Kill(); } catch { }
                MessageBox.Show("CutFlow AI server did not respond in time." + errText, "CutFlow AI", MessageBoxButtons.OK, MessageBoxIcon.Error);
                return;
            }

            string browser = FindBrowser();
            if (browser != null)
            {
                string profileDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "CutFlowAI_Window");
                var appPsi = new ProcessStartInfo
                {
                    FileName = browser,
                    Arguments = "--app=" + url + " --user-data-dir=\"" + profileDir + "\" --window-size=1360,860",
                    UseShellExecute = false
                };
                var appProc = Process.Start(appPsi);
                if (appProc != null)
                {
                    appProc.WaitForExit();
                }
                try { if (nodeProc != null && !nodeProc.HasExited) nodeProc.Kill(); } catch { }
            }
            else
            {
                Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
                if (nodeProc != null) nodeProc.WaitForExit();
            }
        }
    }
}
