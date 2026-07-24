namespace PdfReader;

public enum CanvasPerspective
{
    Horizontal,
    Vertical,
    Music,
    Ultra
}

public sealed class ReaderState
{
    public const double MinimumZoom = 0.25;
    public const double MaximumZoom = 4.0;
    public const double ZoomStep = 1.2;

    public double Zoom { get; private set; } = 1.0;

    public CanvasPerspective Perspective { get; private set; } =
        CanvasPerspective.Horizontal;

    public int ZoomPercent => (int)Math.Round(Zoom * 100);

    public void ZoomIn() => SetZoom(Zoom * ZoomStep);

    public void ZoomOut() => SetZoom(Zoom / ZoomStep);

    public void ResetZoom() => SetZoom(1.0);

    public void SetZoom(double zoom)
    {
        Zoom = Math.Clamp(zoom, MinimumZoom, MaximumZoom);
    }

    public void SetPerspective(CanvasPerspective perspective)
    {
        Perspective = perspective;
    }
}
