using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace PdfReader;

public sealed class MainForm : Form
{
    private readonly ReaderState _state = new();
    private readonly WebView2 _viewer = new();
    private readonly ToolStripLabel _zoomLabel = new();
    private readonly ToolStripLabel _statusLabel = new();
    private readonly string? _initialPdf;
    private readonly bool _smokeMode;
    private bool _viewerReady;
    private string? _pendingPdf;
    private bool _isClosing;

    public MainForm(string? initialPdf, bool smokeMode)
    {
        _initialPdf = initialPdf;
        _smokeMode = smokeMode;

        Text = "PDF Reader";
        StartPosition = FormStartPosition.CenterScreen;
        MinimumSize = new Size(720, 520);
        ClientSize = new Size(1200, 820);
        BackColor = Color.FromArgb(231, 234, 233);
        KeyPreview = true;

        var toolbar = BuildToolbar();
        _viewer.Dock = DockStyle.Fill;
        _viewer.BackColor = Color.FromArgb(231, 234, 233);

        Controls.Add(_viewer);
        Controls.Add(toolbar);

        Shown += OnShown;
        FormClosing += (_, _) => _isClosing = true;
        KeyDown += OnKeyDown;
    }

    private ToolStrip BuildToolbar()
    {
        var toolbar = new ToolStrip
        {
            Dock = DockStyle.Top,
            GripStyle = ToolStripGripStyle.Hidden,
            Padding = new Padding(8, 6, 8, 6),
            AutoSize = true,
            RenderMode = ToolStripRenderMode.System
        };

        var openButton = new ToolStripButton("Open PDF");
        openButton.Click += (_, _) => ChoosePdf();

        var zoomOutButton = new ToolStripButton("−")
        {
            ToolTipText = "Zoom out"
        };
        zoomOutButton.Click += (_, _) => ChangeZoom(_state.ZoomOut);

        _zoomLabel.Text = "100%";
        _zoomLabel.AutoSize = false;
        _zoomLabel.Width = 56;
        _zoomLabel.TextAlign = ContentAlignment.MiddleCenter;

        var zoomInButton = new ToolStripButton("+")
        {
            ToolTipText = "Zoom in"
        };
        zoomInButton.Click += (_, _) => ChangeZoom(_state.ZoomIn);

        var resetButton = new ToolStripButton("Reset")
        {
            ToolTipText = "Reset zoom to 100%"
        };
        resetButton.Click += (_, _) => ChangeZoom(_state.ResetZoom);

        _statusLabel.Text = "Open a local PDF";
        _statusLabel.Margin = new Padding(12, 1, 0, 2);

        toolbar.Items.Add(openButton);
        toolbar.Items.Add(new ToolStripSeparator());
        toolbar.Items.Add(zoomOutButton);
        toolbar.Items.Add(_zoomLabel);
        toolbar.Items.Add(zoomInButton);
        toolbar.Items.Add(resetButton);
        toolbar.Items.Add(new ToolStripSeparator());
        toolbar.Items.Add(_statusLabel);
        return toolbar;
    }

    private async void OnShown(object? sender, EventArgs eventArgs)
    {
        try
        {
            await _viewer.EnsureCoreWebView2Async();
            _viewerReady = true;
            _viewer.CoreWebView2.Settings.AreDevToolsEnabled = false;
            _viewer.CoreWebView2.Settings.AreDefaultContextMenusEnabled = true;
            _viewer.CoreWebView2.NavigationCompleted += OnNavigationCompleted;

            var pdfToOpen = _pendingPdf ?? _initialPdf;
            _pendingPdf = null;
            if (!string.IsNullOrWhiteSpace(pdfToOpen))
            {
                OpenPdf(pdfToOpen);
            }
        }
        catch (Exception exception)
        {
            if (_isClosing || IsDisposed || Disposing)
            {
                return;
            }
            Fail($"The Windows PDF viewer could not start: {exception.Message}", exception);
        }
    }

    private void ChoosePdf()
    {
        using var dialog = new OpenFileDialog
        {
            Title = "Open PDF",
            Filter = "PDF documents (*.pdf)|*.pdf",
            CheckFileExists = true,
            Multiselect = false,
            RestoreDirectory = true
        };

        if (dialog.ShowDialog(this) == DialogResult.OK)
        {
            OpenPdf(dialog.FileName);
        }
    }

    private void OpenPdf(string? candidate)
    {
        if (!PdfFile.TryValidate(candidate, out var fullPath, out var error))
        {
            Fail(error);
            return;
        }

        if (!_viewerReady)
        {
            _pendingPdf = fullPath;
            return;
        }

        _pendingPdf = null;
        _state.ResetZoom();
        ApplyZoom();
        Text = $"{Path.GetFileName(fullPath)} — PDF Reader";
        _statusLabel.Text = "Loading…";
        _viewer.Source = new Uri(fullPath);
    }

    private void OnNavigationCompleted(
        object? sender,
        CoreWebView2NavigationCompletedEventArgs eventArgs)
    {
        if (!eventArgs.IsSuccess)
        {
            Fail($"The PDF could not be displayed ({eventArgs.WebErrorStatus}).");
            return;
        }

        _statusLabel.Text = "Ready";
        if (_smokeMode)
        {
            BeginInvoke(async () =>
            {
                ChangeZoom(_state.ZoomIn);
                ChangeZoom(_state.ZoomOut);
                await Task.Delay(350);
                Close();
            });
        }
    }

    private void ChangeZoom(Action change)
    {
        change();
        ApplyZoom();
    }

    private void ApplyZoom()
    {
        _zoomLabel.Text = $"{_state.ZoomPercent}%";
        _viewer.ZoomFactor = _state.Zoom;
    }

    private void OnKeyDown(object? sender, KeyEventArgs eventArgs)
    {
        if (eventArgs.Control && eventArgs.KeyCode == Keys.O)
        {
            ChoosePdf();
            eventArgs.SuppressKeyPress = true;
        }
        else if (eventArgs.Control &&
                 (eventArgs.KeyCode == Keys.Add ||
                  eventArgs.KeyCode == Keys.Oemplus))
        {
            ChangeZoom(_state.ZoomIn);
            eventArgs.SuppressKeyPress = true;
        }
        else if (eventArgs.Control &&
                 (eventArgs.KeyCode == Keys.Subtract ||
                  eventArgs.KeyCode == Keys.OemMinus))
        {
            ChangeZoom(_state.ZoomOut);
            eventArgs.SuppressKeyPress = true;
        }
        else if (eventArgs.Control && eventArgs.KeyCode == Keys.D0)
        {
            ChangeZoom(_state.ResetZoom);
            eventArgs.SuppressKeyPress = true;
        }
    }

    private void Fail(string message, Exception? exception = null)
    {
        if (exception is not null)
        {
            CrashLog.Write(exception);
        }

        _statusLabel.Text = "Could not open PDF";
        if (_smokeMode)
        {
            Environment.ExitCode = 1;
            Close();
            return;
        }

        MessageBox.Show(
            this,
            message,
            "PDF Reader",
            MessageBoxButtons.OK,
            MessageBoxIcon.Error);
    }
}
