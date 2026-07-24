using System.Globalization;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace PdfReader;

public sealed class MainForm : Form
{
    private const string AppHost = "app.pdfreader";
    private const string DocumentHost = "document.pdfreader";

    private readonly ReaderState _state = new();
    private readonly WebView2 _viewer = new();
    private readonly ToolStripLabel _zoomLabel = new();
    private readonly ToolStripLabel _statusLabel = new();
    private readonly ToolStripButton _horizontalPerspectiveButton =
        new("Horizontal");
    private readonly ToolStripButton _verticalPerspectiveButton =
        new("Vertical");
    private readonly ToolStripButton _musicPerspectiveButton =
        new("Music");
    private readonly ToolStripButton _ultraPerspectiveButton =
        new("Ultra");
    private readonly string? _initialPdf;
    private readonly bool _smokeMode;
    private bool _viewerReady;
    private bool _canvasReady;
    private bool _documentMappingSet;
    private bool _smokeRunning;
    private bool _isClosing;
    private string? _pendingPdf;

    public MainForm(string? initialPdf, bool smokeMode)
    {
        _initialPdf = initialPdf;
        _smokeMode = smokeMode;

        Text = "PDF Reader";
        StartPosition = FormStartPosition.CenterScreen;
        MinimumSize = new Size(720, 520);
        ClientSize = new Size(1200, 820);
        BackColor = Color.FromArgb(223, 229, 226);
        KeyPreview = true;

        var toolbar = BuildToolbar();
        _viewer.Dock = DockStyle.Fill;
        _viewer.BackColor = Color.FromArgb(223, 229, 226);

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

        _horizontalPerspectiveButton.CheckOnClick = false;
        _horizontalPerspectiveButton.ToolTipText =
            "Place page 1 at the left and continue toward the right";
        _horizontalPerspectiveButton.Click += (_, _) =>
            SetPerspective(CanvasPerspective.Horizontal);

        _verticalPerspectiveButton.CheckOnClick = false;
        _verticalPerspectiveButton.ToolTipText =
            "Place page 1 at the top and continue downward";
        _verticalPerspectiveButton.Click += (_, _) =>
            SetPerspective(CanvasPerspective.Vertical);

        _musicPerspectiveButton.CheckOnClick = false;
        _musicPerspectiveButton.ToolTipText =
            "Trim empty borders and large blank bands for sheet music";
        _musicPerspectiveButton.Click += (_, _) =>
            SetPerspective(CanvasPerspective.Music);

        _ultraPerspectiveButton.CheckOnClick = false;
        _ultraPerspectiveButton.ToolTipText =
            "Flatten individually cropped music systems into one tight ribbon";
        _ultraPerspectiveButton.Click += (_, _) =>
            SetPerspective(CanvasPerspective.Ultra);
        UpdatePerspectiveButtons();

        _statusLabel.Text = "Open a local PDF";
        _statusLabel.Margin = new Padding(12, 1, 0, 2);

        toolbar.Items.Add(openButton);
        toolbar.Items.Add(new ToolStripSeparator());
        toolbar.Items.Add(zoomOutButton);
        toolbar.Items.Add(_zoomLabel);
        toolbar.Items.Add(zoomInButton);
        toolbar.Items.Add(resetButton);
        toolbar.Items.Add(new ToolStripSeparator());
        toolbar.Items.Add(new ToolStripLabel("Perspective:"));
        toolbar.Items.Add(_horizontalPerspectiveButton);
        toolbar.Items.Add(_verticalPerspectiveButton);
        toolbar.Items.Add(_musicPerspectiveButton);
        toolbar.Items.Add(_ultraPerspectiveButton);
        toolbar.Items.Add(new ToolStripSeparator());
        toolbar.Items.Add(_statusLabel);
        return toolbar;
    }

    private async void OnShown(object? sender, EventArgs eventArgs)
    {
        try
        {
            await _viewer.EnsureCoreWebView2Async();
            if (_isClosing)
            {
                return;
            }

            _viewerReady = true;
            _viewer.ZoomFactor = 1;
            _viewer.CoreWebView2.Settings.AreDevToolsEnabled = false;
            _viewer.CoreWebView2.Settings.AreDefaultContextMenusEnabled = false;
            _viewer.CoreWebView2.Settings.AreBrowserAcceleratorKeysEnabled = false;
            _viewer.CoreWebView2.WebMessageReceived += OnWebMessageReceived;
            _viewer.CoreWebView2.NavigationCompleted += OnNavigationCompleted;

            var assets = Path.Combine(AppContext.BaseDirectory, "wwwroot");
            _viewer.CoreWebView2.SetVirtualHostNameToFolderMapping(
                AppHost,
                assets,
                CoreWebView2HostResourceAccessKind.DenyCors);

            var pdfToOpen = _pendingPdf ?? _initialPdf;
            _pendingPdf = null;
            if (!string.IsNullOrWhiteSpace(pdfToOpen))
            {
                OpenPdf(pdfToOpen);
            }
            else
            {
                _viewer.CoreWebView2.Navigate($"https://{AppHost}/index.html");
            }
        }
        catch (Exception exception)
        {
            if (_isClosing || IsDisposed || Disposing)
            {
                return;
            }
            Fail($"The PDF Canvas could not start: {exception.Message}", exception);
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

        var directory = Path.GetDirectoryName(fullPath)!;
        if (_documentMappingSet)
        {
            _viewer.CoreWebView2.ClearVirtualHostNameToFolderMapping(
                DocumentHost);
        }
        _viewer.CoreWebView2.SetVirtualHostNameToFolderMapping(
            DocumentHost,
            directory,
            CoreWebView2HostResourceAccessKind.Allow);
        _documentMappingSet = true;

        _canvasReady = false;
        _state.ResetZoom();
        UpdateZoomLabel();
        Text = $"{Path.GetFileName(fullPath)} — PDF Reader";
        _statusLabel.Text = "Loading PDF…";

        var documentUrl =
            $"https://{DocumentHost}/{Uri.EscapeDataString(Path.GetFileName(fullPath))}";
        var viewerUrl =
            $"https://{AppHost}/index.html?file={Uri.EscapeDataString(documentUrl)}";
        _viewer.CoreWebView2.Navigate(viewerUrl);
    }

    private void OnNavigationCompleted(
        object? sender,
        CoreWebView2NavigationCompletedEventArgs eventArgs)
    {
        if (!eventArgs.IsSuccess)
        {
            Fail($"The PDF Canvas could not load ({eventArgs.WebErrorStatus}).");
        }
    }

    private void OnWebMessageReceived(
        object? sender,
        CoreWebView2WebMessageReceivedEventArgs eventArgs)
    {
        try
        {
            using var message = JsonDocument.Parse(eventArgs.WebMessageAsJson);
            var root = message.RootElement;
            var type = root.GetProperty("type").GetString();

            switch (type)
            {
                case "viewer-ready":
                    _canvasReady = true;
                    ApplyPerspective();
                    ApplyZoom();
                    break;
                case "document-loading":
                    _statusLabel.Text = "Loading PDF…";
                    break;
                case "document-ready":
                    _statusLabel.Text =
                        $"Rendering {root.GetProperty("pages").GetInt32()} pages…";
                    break;
                case "document-loaded":
                    var pages = root.GetProperty("pages").GetInt32();
                    _statusLabel.Text = $"{pages} {(pages == 1 ? "page" : "pages")} · Ready";
                    if (_smokeMode && !_smokeRunning)
                    {
                        _ = RunCanvasSmokeAsync();
                    }
                    break;
                case "music-analyzing":
                    _statusLabel.Text =
                        $"Analyzing music whitespace on " +
                        $"{root.GetProperty("pages").GetInt32()} pages…";
                    break;
                case "music-ready":
                    var musicPerspective =
                        root.TryGetProperty("perspective", out var readyPerspective)
                            ? readyPerspective.GetString()
                            : "music";
                    _statusLabel.Text =
                        $"{root.GetProperty("pages").GetInt32()} pages · " +
                        $"{(musicPerspective == "ultra" ? "Ultra" : "Music")} ready";
                    break;
                case "error":
                    Fail(root.GetProperty("message").GetString() ??
                         "The PDF Canvas reported an error.");
                    break;
            }
        }
        catch (Exception exception)
        {
            Fail($"The PDF Canvas returned an invalid response: {exception.Message}",
                 exception);
        }
    }

    private async Task RunCanvasSmokeAsync()
    {
        _smokeRunning = true;
        try
        {
            _state.SetPerspective(CanvasPerspective.Vertical);
            ApplyPerspective();
            await Task.Delay(250);
            var verticalState = await GetCanvasStateAsync();
            var verticalVerified =
                verticalState.GetProperty("perspective").GetString() ==
                "vertical" &&
                verticalState.GetProperty("pagesTopToBottom").GetBoolean() &&
                verticalState.GetProperty("firstPageTop").GetDouble() <= 50;
            if (!verticalVerified)
            {
                throw new InvalidOperationException(
                    $"Vertical perspective was not valid: {verticalState}");
            }

            _state.SetPerspective(CanvasPerspective.Music);
            ApplyPerspective();
            JsonElement musicState = default;
            var musicVerified = false;
            for (var attempt = 0; attempt < 30; attempt++)
            {
                await Task.Delay(100);
                musicState = await GetCanvasStateAsync();
                musicVerified =
                    musicState.GetProperty("perspective").GetString() ==
                    "music" &&
                    musicState.GetProperty("pagesLeftToRight").GetBoolean() &&
                    musicState.GetProperty("musicAnalyzedPages").GetInt32() ==
                    musicState.GetProperty("pageCount").GetInt32() &&
                    musicState.GetProperty("musicCompactedPages").GetInt32() >
                    0 &&
                    Math.Abs(
                        musicState.GetProperty("surfaceGap").GetDouble()) <
                    0.001 &&
                    Math.Abs(
                        musicState.GetProperty("surfacePaddingLeft")
                            .GetDouble()) <
                    0.001 &&
                    musicState.GetProperty("viewportBackgroundColor")
                        .GetString() ==
                    "rgb(255, 255, 255)" &&
                    musicState.GetProperty("firstPageDisplayedHeight")
                        .GetDouble() <
                    musicState.GetProperty("firstPageOriginalHeight")
                        .GetDouble() *
                    0.98;
                if (musicVerified)
                {
                    break;
                }
            }
            if (!musicVerified)
            {
                throw new InvalidOperationException(
                    $"Music perspective was not compacted: {musicState}");
            }

            _state.SetPerspective(CanvasPerspective.Ultra);
            ApplyPerspective();
            JsonElement ultraState = default;
            var ultraVerified = false;
            for (var attempt = 0; attempt < 30; attempt++)
            {
                await Task.Delay(100);
                ultraState = await GetCanvasStateAsync();
                ultraVerified =
                    ultraState.GetProperty("perspective").GetString() ==
                    "ultra" &&
                    ultraState.GetProperty("pagesLeftToRight").GetBoolean() &&
                    ultraState.GetProperty("musicAnalyzedPages").GetInt32() ==
                    ultraState.GetProperty("pageCount").GetInt32() &&
                    ultraState.GetProperty("ultraCompactedPages").GetInt32() >
                    0 &&
                    ultraState.GetProperty("ultraSystemCount").GetInt32() >
                    ultraState.GetProperty("pageCount").GetInt32() &&
                    ultraState.GetProperty("ultraSystemCount").GetInt32() >
                    ultraState.GetProperty("musicSystemCount").GetInt32() &&
                    ultraState.GetProperty("ultraReducedHeightPages")
                        .GetInt32() >
                    0 &&
                    ultraState.GetProperty("ultraRibbonWidth").GetDouble() <
                    ultraState.GetProperty("untrimmedRibbonWidth")
                        .GetDouble() &&
                    Math.Abs(
                        ultraState.GetProperty("surfaceGap").GetDouble()) <
                    0.001 &&
                    Math.Abs(
                        ultraState.GetProperty("surfacePaddingLeft")
                            .GetDouble()) <
                    0.001 &&
                    ultraState.GetProperty("viewportBackgroundColor")
                        .GetString() ==
                    "rgb(255, 255, 255)" &&
                    ultraState.GetProperty("firstPageDisplayedHeight")
                        .GetDouble() <
                    musicState.GetProperty("firstPageDisplayedHeight")
                        .GetDouble() +
                    0.001;
                if (ultraVerified)
                {
                    break;
                }
            }
            if (!ultraVerified)
            {
                throw new InvalidOperationException(
                    $"Ultra perspective was not more compact: {ultraState}");
            }

            _state.SetPerspective(CanvasPerspective.Horizontal);
            ApplyPerspective();
            await Task.Delay(250);
            _state.SetZoom(2);
            ApplyZoom();
            await Task.Delay(250);
            await _viewer.CoreWebView2.ExecuteScriptAsync(
                "window.pdfReader.panBy(75, 120)");

            JsonElement canvasState = default;
            var verified = false;
            for (var attempt = 0; attempt < 20; attempt++)
            {
                await Task.Delay(100);
                canvasState = await GetCanvasStateAsync();

                verified =
                    canvasState.GetProperty("pageCount").GetInt32() > 0 &&
                    canvasState.GetProperty("perspective").GetString() ==
                    "horizontal" &&
                    canvasState.GetProperty("pagesLeftToRight").GetBoolean() &&
                    canvasState.GetProperty("firstPageLeft").GetDouble() <= 50 &&
                    canvasState.GetProperty("renderedPages").GetInt32() > 0 &&
                    Math.Abs(canvasState.GetProperty("scale").GetDouble() - 2) <
                    0.001 &&
                    canvasState.GetProperty("scrollWidth").GetDouble() >
                    canvasState.GetProperty("clientWidth").GetDouble() &&
                    canvasState.GetProperty("scrollHeight").GetDouble() >
                    canvasState.GetProperty("clientHeight").GetDouble() &&
                    canvasState.GetProperty("scrollLeft").GetDouble() > 0 &&
                    canvasState.GetProperty("scrollTop").GetDouble() > 0;
                if (verified)
                {
                    break;
                }
            }

            if (!verified)
            {
                throw new InvalidOperationException(
                    $"Canvas smoke state was not valid: {canvasState}");
            }

            Environment.ExitCode = 0;
            Close();
        }
        catch (Exception exception)
        {
            Fail($"Canvas zoom/pan smoke failed: {exception.Message}", exception);
        }
    }

    private async Task<JsonElement> GetCanvasStateAsync()
    {
        var stateJson = await _viewer.CoreWebView2.ExecuteScriptAsync(
            "window.pdfReader.getState()");
        using var stateDocument = JsonDocument.Parse(stateJson);
        return stateDocument.RootElement.Clone();
    }

    private void ChangeZoom(Action change)
    {
        change();
        ApplyZoom();
    }

    private void ApplyZoom()
    {
        UpdateZoomLabel();
        if (!_canvasReady || _viewer.CoreWebView2 is null)
        {
            return;
        }

        var scale = _state.Zoom.ToString("0.####", CultureInfo.InvariantCulture);
        _ = _viewer.CoreWebView2.ExecuteScriptAsync(
            $"window.pdfReader.setZoom({scale})");
    }

    private void UpdateZoomLabel()
    {
        _zoomLabel.Text = $"{_state.ZoomPercent}%";
    }

    private void SetPerspective(CanvasPerspective perspective)
    {
        _state.SetPerspective(perspective);
        ApplyPerspective();
    }

    private void ApplyPerspective()
    {
        UpdatePerspectiveButtons();
        if (!_canvasReady || _viewer.CoreWebView2 is null)
        {
            return;
        }

        var perspective = _state.Perspective switch
        {
            CanvasPerspective.Vertical => "vertical",
            CanvasPerspective.Music => "music",
            CanvasPerspective.Ultra => "ultra",
            _ => "horizontal"
        };
        _ = _viewer.CoreWebView2.ExecuteScriptAsync(
            $"window.pdfReader.setPerspective('{perspective}')");
    }

    private void UpdatePerspectiveButtons()
    {
        _horizontalPerspectiveButton.Checked =
            _state.Perspective == CanvasPerspective.Horizontal;
        _verticalPerspectiveButton.Checked =
            _state.Perspective == CanvasPerspective.Vertical;
        _musicPerspectiveButton.Checked =
            _state.Perspective == CanvasPerspective.Music;
        _ultraPerspectiveButton.Checked =
            _state.Perspective == CanvasPerspective.Ultra;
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
