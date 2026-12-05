using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

namespace GuruAI
{
    static class Program
    {
        private const string LiveUrl = "https://ai.webguruji.online/";

        [STAThread]
        static void Main()
        {
            string profileDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "GuruAI",
                "Profile"
            );
            try { Directory.CreateDirectory(profileDir); } catch {}

            string[] candidates = new string[]
            {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Microsoft\Edge\Application\msedge.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Microsoft\Edge\Application\msedge.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"BraveSoftware\Brave-Browser\Application\brave.exe")
            };

            foreach (string browserPath in candidates)
            {
                if (File.Exists(browserPath))
                {
                    try
                    {
                        ProcessStartInfo psi = new ProcessStartInfo();
                        psi.FileName = browserPath;
                        psi.Arguments = string.Format("--app=\"{0}\" --user-data-dir=\"{1}\" --no-first-run", LiveUrl, profileDir);
                        psi.UseShellExecute = false;
                        Process.Start(psi);
                        return;
                    }
                    catch {}
                }
            }

            // Fallback to system default browser
            try
            {
                Process.Start(new ProcessStartInfo(LiveUrl) { UseShellExecute = true });
            }
            catch (Exception ex)
            {
                MessageBox.Show("Unable to launch GuruAI: " + ex.Message, "GuruAI", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }
    }
}
