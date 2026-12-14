using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Windows.Forms;

namespace SiteBlueprintLauncher
{
    static class Program
    {
        [STAThread]
        static void Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            string initialUrl = args.Length > 0 ? args[0] : "";
            Application.Run(new MainForm(initialUrl));
        }
    }

    public class MainForm : Form
    {
        private static readonly string AppVersion = typeof(MainForm).Assembly.GetName().Version.ToString(3);
        private TextBox txtUrl;
        private TextBox txtPages;
        private Button btnDiscover, btnDesign, btnImages;
        private CheckBox chkPriority;
        private Button btnStart;
        private Button btnStop;
        private Button btnListen;
        private Button btnOpenOutput;
        private Button btnExtension;
        private NumericUpDown numDepth;
        private NumericUpDown numPages;
        private CheckBox chkApi;
        private CheckBox chkSnapshots;
        private CheckBox chkVerify;
        private CheckBox chkNoLlm;
        private RichTextBox rtbLog;
        private Label lblStatus;
        private ProgressBar progressBar;

        private Process currentProcess = null;
        private string toolRoot;

        public MainForm(string initialUrl)
        {
            toolRoot = ResolveToolRoot();
            InitializeComponent();
            if (!string.IsNullOrEmpty(initialUrl))
            {
                txtUrl.Text = initialUrl;
            }
        }

        private string ResolveToolRoot()
        {
            string exeDir = AppDomain.CurrentDomain.BaseDirectory;
            if (File.Exists(Path.Combine(exeDir, "bin", "site-blueprint.mjs")))
                return exeDir;

            DirectoryInfo parent = Directory.GetParent(exeDir.TrimEnd(Path.DirectorySeparatorChar));
            string parentDir = parent != null ? parent.FullName : exeDir;
            if (File.Exists(Path.Combine(parentDir, "bin", "site-blueprint.mjs")))
                return parentDir;

            return exeDir;
        }

        private void InitializeComponent()
        {
            this.Text = "site-blueprint v" + AppVersion + " — AI Website Cloner";
            this.Size = new Size(940, 720);
            this.MinimumSize = new Size(930, 600);
            this.StartPosition = FormStartPosition.CenterScreen;
            this.BackColor = Color.FromArgb(24, 24, 27); // Zinc 900
            this.ForeColor = Color.FromArgb(244, 244, 245); // Zinc 100
            this.Font = new Font("Segoe UI", 9.5f, FontStyle.Regular);

            // --- HEADER PANEL ---
            Panel pnlHeader = new Panel
            {
                Dock = DockStyle.Top,
                Height = 64,
                Padding = new Padding(20, 10, 20, 5),
                BackColor = Color.FromArgb(18, 18, 20)
            };

            Label lblTitle = new Label
            {
                Text = "⚡ site-blueprint v" + AppVersion,
                Font = new Font("Segoe UI", 15f, FontStyle.Bold),
                ForeColor = Color.FromArgb(167, 139, 250), // Violet 400
                AutoSize = true,
                Location = new Point(18, 10)
            };

            Label lblSubtitle = new Label
            {
                Text = "Автономный реверс-инжиниринг сайтов → Next.js 16 + Tailwind v4 + Mock API + Chrome Extension",
                Font = new Font("Segoe UI", 8.5f, FontStyle.Regular),
                ForeColor = Color.FromArgb(161, 161, 170), // Zinc 400
                AutoSize = true,
                Location = new Point(20, 38)
            };

            pnlHeader.Controls.Add(lblTitle);
            pnlHeader.Controls.Add(lblSubtitle);

            // --- INPUT & OPTIONS PANEL ---
            Panel pnlControls = new Panel
            {
                Dock = DockStyle.Top,
                Height = 236,
                Padding = new Padding(20, 10, 20, 10),
                BackColor = Color.FromArgb(24, 24, 27)
            };

            Label lblUrl = new Label
            {
                Text = "URL сайта для клонирования:",
                Font = new Font("Segoe UI", 9.5f, FontStyle.Bold),
                ForeColor = Color.FromArgb(228, 228, 231),
                Location = new Point(20, 12),
                AutoSize = true
            };

            txtUrl = new TextBox
            {
                Location = new Point(20, 34),
                Size = new Size(540, 30),
                Font = new Font("Segoe UI", 11f),
                BackColor = Color.FromArgb(39, 39, 42),
                ForeColor = Color.White,
                BorderStyle = BorderStyle.FixedSingle
            };

            Button btnPaste = new Button
            {
                Text = "📋 Вставить",
                Location = new Point(568, 33),
                Size = new Size(95, 30),
                FlatStyle = FlatStyle.Flat,
                BackColor = Color.FromArgb(63, 63, 70),
                ForeColor = Color.White,
                Cursor = Cursors.Hand
            };
            btnPaste.FlatAppearance.BorderSize = 0;
            btnPaste.Click += (s, e) => {
                if (Clipboard.ContainsText()) txtUrl.Text = Clipboard.GetText().Trim();
            };

            btnStart = new Button
            {
                Text = "🚀 Клонировать",
                Location = new Point(670, 31),
                Size = new Size(165, 34),
                FlatStyle = FlatStyle.Flat,
                BackColor = Color.FromArgb(124, 58, 237), // Violet 600
                ForeColor = Color.White,
                Font = new Font("Segoe UI", 10.5f, FontStyle.Bold),
                Cursor = Cursors.Hand
            };
            btnStart.FlatAppearance.BorderSize = 0;
            btnStart.Click += BtnStart_Click;

            btnStop = new Button
            {
                Text = "🛑 Стоп",
                Location = new Point(670, 31),
                Size = new Size(165, 34),
                FlatStyle = FlatStyle.Flat,
                BackColor = Color.FromArgb(225, 29, 72), // Rose 600
                ForeColor = Color.White,
                Font = new Font("Segoe UI", 10.5f, FontStyle.Bold),
                Visible = false,
                Cursor = Cursors.Hand
            };
            btnStop.FlatAppearance.BorderSize = 0;
            btnStop.Click += BtnStop_Click;

            // Options Row 1
            Label lblDepth = new Label { Text = "Глубина:", Location = new Point(20, 75), AutoSize = true, ForeColor = Color.FromArgb(161, 161, 170) };
            numDepth = new NumericUpDown
            {
                Location = new Point(85, 73),
                Size = new Size(45, 24),
                Minimum = 0,
                Maximum = 5,
                Value = 2,
                BackColor = Color.FromArgb(39, 39, 42),
                ForeColor = Color.White
            };

            Label lblPages = new Label { Text = "Макс. стр:", Location = new Point(145, 75), AutoSize = true, ForeColor = Color.FromArgb(161, 161, 170) };
            numPages = new NumericUpDown
            {
                Location = new Point(215, 73),
                Size = new Size(55, 24),
                Minimum = 1,
                Maximum = 100,
                Value = 15,
                BackColor = Color.FromArgb(39, 39, 42),
                ForeColor = Color.White
            };

            chkApi = new CheckBox { Text = "API-моки", Checked = true, Location = new Point(290, 74), AutoSize = true, Cursor = Cursors.Hand };
            chkSnapshots = new CheckBox { Text = "SingleFile снимки", Checked = true, Location = new Point(380, 74), AutoSize = true, Cursor = Cursors.Hand };
            chkVerify = new CheckBox { Text = "Verify & Heal", Checked = true, Location = new Point(520, 74), AutoSize = true, Cursor = Cursors.Hand };
            chkNoLlm = new CheckBox { Text = "Без AI", Checked = false, Location = new Point(635, 74), AutoSize = true, Cursor = Cursors.Hand };

            // Quick Actions Row 2
            btnListen = new Button
            {
                Text = "📡 Сервер расширения (listen:3005)",
                Location = new Point(20, 110),
                Size = new Size(240, 30),
                FlatStyle = FlatStyle.Flat,
                BackColor = Color.FromArgb(37, 99, 235), // Blue 600
                ForeColor = Color.White,
                Cursor = Cursors.Hand
            };
            btnListen.FlatAppearance.BorderSize = 0;
            btnListen.Click += BtnListen_Click;

            btnOpenOutput = new Button
            {
                Text = "📁 Папка output/",
                Location = new Point(270, 110),
                Size = new Size(130, 30),
                FlatStyle = FlatStyle.Flat,
                BackColor = Color.FromArgb(63, 63, 70),
                ForeColor = Color.White,
                Cursor = Cursors.Hand
            };
            btnOpenOutput.FlatAppearance.BorderSize = 0;
            btnOpenOutput.Click += (s, e) => {
                string outDir = Path.Combine(toolRoot, "output");
                if (!Directory.Exists(outDir)) Directory.CreateDirectory(outDir);
                Process.Start("explorer.exe", outDir);
            };

            btnExtension = new Button
            {
                Text = "🧩 Расширение Chrome",
                Location = new Point(410, 110),
                Size = new Size(160, 30),
                FlatStyle = FlatStyle.Flat,
                BackColor = Color.FromArgb(5, 150, 105), // Emerald 600
                ForeColor = Color.White,
                Cursor = Cursors.Hand
            };
            btnExtension.FlatAppearance.BorderSize = 0;
            btnExtension.Click += (s, e) => {
                string extDir = Path.Combine(toolRoot, "extension");
                if (Directory.Exists(extDir)) Process.Start("explorer.exe", extDir);
                MessageBox.Show(
                    "Как установить расширение в Chrome / Edge / Brave:\n\n" +
                    "1. Откройте в браузере chrome://extensions\n" +
                    "2. Включите 'Режим разработчика' (вверху справа)\n" +
                    "3. Нажмите 'Загрузить распакованное расширение'\n" +
                    "4. Выберите открывшуюся папку 'extension'!\n\n" +
                    "В попапе доступны: 'Клонировать страницу', 'Клонировать сайт' и '🎯 Выбрать компонент (JSX в буфер)'.",
                    "Установка расширения",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Information);
            };

            Button btnMcp = new Button
            {
                Text = "🔌 MCP Конфиг",
                Location = new Point(580, 110),
                Size = new Size(145, 30),
                FlatStyle = FlatStyle.Flat,
                BackColor = Color.FromArgb(124, 58, 237), // Violet 600
                ForeColor = Color.White,
                Cursor = Cursors.Hand
            };
            btnMcp.FlatAppearance.BorderSize = 0;
            btnMcp.Click += (s, e) => {
                string binPath = Path.Combine(toolRoot, "bin", "site-blueprint.mjs").Replace("\\", "/");
                string mcpJson = "{\n  \"mcpServers\": {\n    \"site-blueprint\": {\n      \"command\": \"node\",\n      \"args\": [\"" + binPath + "\", \"mcp\"]\n    }\n  }\n}";
                try { Clipboard.SetText(mcpJson); } catch { }
                AppendLog("\n✔ MCP-конфиг для Cursor / Claude Code скопирован в буфер обмена!", Color.LightGreen);
                AppendLog(mcpJson, Color.Cyan);
            };

            Button btnHeal = new Button
            {
                Text = "🩹 Heal проекта",
                Location = new Point(735, 110),
                Size = new Size(145, 30),
                FlatStyle = FlatStyle.Flat,
                BackColor = Color.FromArgb(217, 119, 6), // Amber 600
                ForeColor = Color.White,
                Cursor = Cursors.Hand
            };
            btnHeal.FlatAppearance.BorderSize = 0;
            btnHeal.Click += (s, e) => {
                using (FolderBrowserDialog fbd = new FolderBrowserDialog())
                {
                    string outDir = Path.Combine(toolRoot, "output");
                    if (Directory.Exists(outDir)) fbd.SelectedPath = outDir;
                    fbd.Description = "Выберите папку клона в output/ для сборки и самоисправления (heal):";
                    if (fbd.ShowDialog() == DialogResult.OK && !string.IsNullOrEmpty(fbd.SelectedPath))
                    {
                        string script = Path.Combine(toolRoot, "bin", "site-blueprint.mjs");
                        StartRunner(string.Format("\"{0}\" heal \"{1}\"", script, fbd.SelectedPath), "Самоисправление сборки " + Path.GetFileName(fbd.SelectedPath));
                    }
                }
            };

            Label lblRoutes = new Label {Text = "Страницы (--pages)", AutoSize = true, Location = new Point(20, 157)};
            txtPages = new TextBox {Location = new Point(155, 153), Size = new Size(228, 28), BackColor = Color.FromArgb(39, 39, 42), ForeColor = Color.White};
            chkPriority = new CheckBox {Text = "Только приоритетные", Location = new Point(394, 155), AutoSize = true};
            btnDiscover = new Button {Text = "🔍 Найти разделы", Location = new Point(580, 150), Size = new Size(145, 32), FlatStyle = FlatStyle.Flat};
            btnDesign = new Button {Text = "Экспорт дизайна", Location = new Point(735, 150), Size = new Size(145, 32), FlatStyle = FlatStyle.Flat};
            btnImages = new Button {Text = "Скачать изображения с сайта", Location = new Point(20, 191), Size = new Size(245, 32), FlatStyle = FlatStyle.Flat};
            btnImages.Click += BtnStart_Click;
            btnDiscover.Click += BtnStart_Click;
            btnDesign.Click += BtnStart_Click;
            pnlControls.Controls.AddRange(new Control[]{lblRoutes, txtPages, chkPriority, btnDiscover, btnDesign, btnImages});
            pnlControls.Controls.Add(lblUrl);
            pnlControls.Controls.Add(txtUrl);
            pnlControls.Controls.Add(btnPaste);
            pnlControls.Controls.Add(btnStart);
            pnlControls.Controls.Add(btnStop);
            pnlControls.Controls.Add(lblDepth);
            pnlControls.Controls.Add(numDepth);
            pnlControls.Controls.Add(lblPages);
            pnlControls.Controls.Add(numPages);
            pnlControls.Controls.Add(chkApi);
            pnlControls.Controls.Add(chkSnapshots);
            pnlControls.Controls.Add(chkVerify);
            pnlControls.Controls.Add(chkNoLlm);
            pnlControls.Controls.Add(btnListen);
            pnlControls.Controls.Add(btnOpenOutput);
            pnlControls.Controls.Add(btnExtension);
            pnlControls.Controls.Add(btnMcp);
            pnlControls.Controls.Add(btnHeal);

            // --- STATUS BAR PANEL ---
            Panel pnlStatus = new Panel
            {
                Dock = DockStyle.Bottom,
                Height = 32,
                BackColor = Color.FromArgb(18, 18, 20),
                Padding = new Padding(15, 6, 15, 6)
            };

            lblStatus = new Label
            {
                Text = "Готов к работе",
                ForeColor = Color.FromArgb(161, 161, 170),
                AutoSize = true,
                Location = new Point(12, 6)
            };

            progressBar = new ProgressBar
            {
                Dock = DockStyle.Right,
                Width = 140,
                Style = ProgressBarStyle.Marquee,
                Visible = false
            };

            pnlStatus.Controls.Add(lblStatus);
            pnlStatus.Controls.Add(progressBar);

            // --- LOG CONSOLE ---
            rtbLog = new RichTextBox
            {
                Dock = DockStyle.Fill,
                BackColor = Color.FromArgb(9, 9, 11), // Zinc 950
                ForeColor = Color.FromArgb(228, 228, 231),
                Font = new Font("Consolas", 10f),
                ReadOnly = true,
                BorderStyle = BorderStyle.None,
                ScrollBars = RichTextBoxScrollBars.Vertical
            };

            Panel pnlLogContainer = new Panel
            {
                Dock = DockStyle.Fill,
                Padding = new Padding(15, 0, 15, 5),
                BackColor = Color.FromArgb(24, 24, 27)
            };
            pnlLogContainer.Controls.Add(rtbLog);

            this.Controls.Add(pnlLogContainer);
            this.Controls.Add(pnlStatus);
            this.Controls.Add(pnlControls);
            this.Controls.Add(pnlHeader);

            AppendLog("⚡ site-blueprint v" + AppVersion + " инициализирован. Рабочая папка: " + toolRoot, Color.Cyan);
            AppendLog("💡 Введите ссылку на сайт и нажмите 'Клонировать', либо запустите сервер расширения.", Color.Gray);
        }

        private string FindNodeExecutable()
        {
            // Check PATH first
            string pathEnv = Environment.GetEnvironmentVariable("PATH") ?? "";
            string[] dirs = pathEnv.Split(Path.PathSeparator);
            foreach (var d in dirs)
            {
                try
                {
                    string candidate = Path.Combine(d.Trim(), "node.exe");
                    if (File.Exists(candidate)) return candidate;
                }
                catch { }
            }

            // Common default install locations on Windows
            string[] defaults = new[] {
                @"C:\Program Files\nodejs\node.exe",
                @"C:\Program Files (x86)\nodejs\node.exe",
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Programs\node\node.exe")
            };
            foreach (var def in defaults)
            {
                if (File.Exists(def)) return def;
            }

            return null;
        }

        private void BtnStart_Click(object sender, EventArgs e)
        {
            string url = txtUrl.Text.Trim();
            if (string.IsNullOrEmpty(url))
            {
                MessageBox.Show("Пожалуйста, введите URL сайта (например, https://example.com)", "Внимание", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                txtUrl.Focus();
                return;
            }

            if (!url.StartsWith("http://", StringComparison.OrdinalIgnoreCase) && !url.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
            {
                url = "https://" + url;
                txtUrl.Text = url;
            }

            Uri parsed;
            if (!Uri.TryCreate(url, UriKind.Absolute, out parsed) || url.Contains("\"") || url.Contains("\\") || txtPages.Text.Contains("\"") || txtPages.Text.Contains("\\"))
            {
                MessageBox.Show("Проверьте URL и список страниц. Кавычки и обратная косая черта запрещены.");
                return;
            }
            StringBuilder args = new StringBuilder();
            args.AppendFormat("\"{0}\" ", Path.Combine(toolRoot, "bin", "site-blueprint.mjs"));
            if (sender == btnDesign)
            {
                args.AppendFormat("design \"{0}\"", url);
                StartRunner(args.ToString(), "Экспорт дизайна");
                return;
            }
            if (sender == btnImages) args.Append("images ");
            args.AppendFormat("\"{0}\" ", url);
            if (chkPriority.Checked) args.Append("--priority-only ");
            if (sender == btnDiscover)
            {
                args.Append("--dry-run --max-pages 100 --depth 1 ");
                StartRunner(args.ToString(), "Поиск разделов", true);
                return;
            }
            if (txtPages.Text.Trim().Length > 0) args.AppendFormat("--pages \"{0}\" ", txtPages.Text.Trim());
            args.AppendFormat("--depth {0} ", (int)numDepth.Value);
            args.AppendFormat("--max-pages {0} ", (int)numPages.Value);

            if (sender == btnImages)
            {
                StartRunner(args.ToString(), "Скачивание изображений");
                return;
            }

            if (!chkApi.Checked) args.Append("--no-api ");
            if (!chkSnapshots.Checked) args.Append("--no-snapshot ");
            if (!chkVerify.Checked) args.Append("--no-verify ");
            if (chkNoLlm.Checked) args.Append("--no-llm ");

            StartRunner(args.ToString(), "Клонирование " + url);
        }

        private void BtnListen_Click(object sender, EventArgs e)
        {
            string script = Path.Combine(toolRoot, "bin", "site-blueprint.mjs");
            StartRunner(string.Format("\"{0}\" listen --port 3005", script), "Сервер расширения (порт 3005)");
        }

        private void SelectRoutes(List<string> routes)
        {
            if (routes.Count == 0) { lblStatus.Text = "Разделы не найдены"; return; }
            using (Form dialog = new Form { Text = "Выберите разделы сайта", Width = 620, Height = 470, StartPosition = FormStartPosition.CenterParent })
            {
                CheckedListBox list = new CheckedListBox { Dock = DockStyle.Fill, CheckOnClick = true, HorizontalScrollbar = true };
                HashSet<string> selected = new HashSet<string>(txtPages.Text.Split(','));
                foreach (string route in routes) list.Items.Add(route, selected.Contains(route));
                Button apply = new Button { Text = "Применить выбор", Dock = DockStyle.Bottom, Height = 36, DialogResult = DialogResult.OK };
                dialog.Controls.Add(list);
                dialog.Controls.Add(apply);
                if (dialog.ShowDialog(this) != DialogResult.OK) return;
                List<string> chosen = new List<string>();
                foreach (string route in list.CheckedItems) chosen.Add(route);
                txtPages.Text = string.Join(",", chosen.ToArray());
                if (chosen.Count > 0)
                {
                    numDepth.Value = Math.Max(numDepth.Value, 1);
                    numPages.Value = Math.Min(numPages.Maximum, chosen.Count + (chosen.Contains(routes[0]) ? 0 : 1));
                }
            }
        }

        private void StartRunner(string nodeArgs, string taskDesc, bool discover = false)
        {
            if (currentProcess != null) return;
            List<string> routes = new List<string>();
            string nodePath = FindNodeExecutable();
            if (string.IsNullOrEmpty(nodePath))
            {
                MessageBox.Show("Node.js 20+ не обнаружен в системе. Пожалуйста, установите Node.js с официального сайта https://nodejs.org", "Node.js не найден", MessageBoxButtons.OK, MessageBoxIcon.Error);
                return;
            }

            string scriptPath = Path.Combine(toolRoot, "bin", "site-blueprint.mjs");
            if (!File.Exists(scriptPath))
            {
                MessageBox.Show("Файл bin/site-blueprint.mjs не найден в директории:\n" + toolRoot, "Ошибка", MessageBoxButtons.OK, MessageBoxIcon.Error);
                return;
            }

            btnDiscover.Enabled = btnDesign.Enabled = btnImages.Enabled = false;
            btnStart.Visible = false;
            btnStop.Visible = true;
            progressBar.Visible = true;
            lblStatus.Text = taskDesc + "...";
            rtbLog.Clear();
            AppendLog("▶ Запуск: " + taskDesc, Color.FromArgb(167, 139, 250));

            try
            {
                currentProcess = new Process();
                currentProcess.StartInfo.FileName = nodePath;
                currentProcess.StartInfo.Arguments = nodeArgs;
                currentProcess.StartInfo.WorkingDirectory = toolRoot;
                currentProcess.StartInfo.UseShellExecute = false;
                currentProcess.StartInfo.RedirectStandardOutput = true;
                currentProcess.StartInfo.RedirectStandardError = true;
                currentProcess.StartInfo.CreateNoWindow = true;
                currentProcess.StartInfo.StandardOutputEncoding = Encoding.UTF8;
                currentProcess.StartInfo.StandardErrorEncoding = Encoding.UTF8;
                currentProcess.EnableRaisingEvents = true;

                if (discover) currentProcess.StartInfo.EnvironmentVariables["SB_GUI_ROUTES"] = "1";
                currentProcess.OutputDataReceived += (s, ev) => {
                    if (discover && ev.Data != null && ev.Data.StartsWith("SB_ROUTE="))
                    {
                        string route = ev.Data.Substring(9);
                        if (route.StartsWith("/") && !route.StartsWith("//")) routes.Add(route.Replace(",", "%2C"));
                    }
                    else if (ev.Data != null) SafeLog(ev.Data);
                };
                currentProcess.ErrorDataReceived += (s, ev) => {
                    if (ev.Data != null) SafeLog(ev.Data, Color.FromArgb(244, 63, 94)); // Rose 500
                };
                currentProcess.Exited += (s, ev) => {
                    ((Process)s).WaitForExit(); // drain redirected stdout before opening the selection dialog
                    this.BeginInvoke((Action)(() => {
                        int code = 0;
                        try { code = currentProcess.ExitCode; } catch { }
                        btnDiscover.Enabled = btnDesign.Enabled = btnImages.Enabled = true;
                        btnStart.Visible = true;
                        btnStop.Visible = false;
                        progressBar.Visible = false;
                        if (code == 0 && discover)
                        {
                            lblStatus.Text = "Найдено разделов: " + routes.Count;
                            SelectRoutes(routes);
                        }
                        else if (code == 0)
                        {
                            lblStatus.Text = "Готово! Результаты сохранены в output/";
                            AppendLog("\n✓ Процесс успешно завершён (код 0). Результат готов!", Color.FromArgb(52, 211, 153));
                        }
                        else
                        {
                            lblStatus.Text = "Завершено с ошибкой (код " + code + ")";
                            AppendLog(string.Format("\n✖ Процесс завершён с кодом {0}.", code), Color.FromArgb(248, 113, 113));
                        }
                        currentProcess = null;
                    }));
                };

                currentProcess.Start();
                currentProcess.BeginOutputReadLine();
                currentProcess.BeginErrorReadLine();
            }
            catch (Exception ex)
            {
                btnDiscover.Enabled = btnDesign.Enabled = btnImages.Enabled = true;
                btnStart.Visible = true;
                btnStop.Visible = false;
                progressBar.Visible = false;
                lblStatus.Text = "Ошибка запуска";
                AppendLog("Ошибка запуска: " + ex.Message, Color.Red);
                currentProcess = null;
            }
        }

        private void BtnStop_Click(object sender, EventArgs e)
        {
            if (currentProcess != null && !currentProcess.HasExited)
            {
                try
                {
                    currentProcess.Kill();
                    AppendLog("⏹ Процесс остановлен пользователем.", Color.Orange);
                }
                catch (Exception ex)
                {
                    AppendLog("Не удалось остановить процесс: " + ex.Message, Color.Red);
                }
            }
        }

        private static readonly Regex AnsiRegex = new Regex(@"\x1B\[[0-9;]*[a-zA-Z]");

        private void SafeLog(string rawLine, Color? overrideColor = null)
        {
            if (this.IsDisposed || !this.IsHandleCreated) return;
            this.BeginInvoke((Action)(() => {
                string line = AnsiRegex.Replace(rawLine, "");
                Color col = overrideColor ?? Color.FromArgb(228, 228, 231);

                if (!overrideColor.HasValue)
                {
                    if (line.Contains("✓") || line.Contains("Готово")) col = Color.FromArgb(52, 211, 153); // Emerald
                    else if (line.Contains("▶") || line.Contains("•")) col = Color.FromArgb(96, 165, 250); // Sky
                    else if (line.Contains("!") || line.Contains("warn")) col = Color.FromArgb(251, 191, 36); // Amber
                    else if (line.Contains("✖") || line.Contains("error") || line.Contains("Error")) col = Color.FromArgb(248, 113, 113); // Rose
                    else if (line.Contains("http://") || line.Contains("https://")) col = Color.FromArgb(167, 139, 250); // Violet
                }

                AppendLog(line, col);
            }));
        }

        private void AppendLog(string text, Color color)
        {
            rtbLog.SelectionStart = rtbLog.TextLength;
            rtbLog.SelectionLength = 0;
            rtbLog.SelectionColor = color;
            rtbLog.AppendText(text + Environment.NewLine);
            rtbLog.ScrollToCaret();
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            if (currentProcess != null && !currentProcess.HasExited)
            {
                try { currentProcess.Kill(); } catch { }
            }
            base.OnFormClosing(e);
        }
    }
}
