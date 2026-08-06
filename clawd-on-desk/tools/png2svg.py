#!/usr/bin/env python3
"""PNG → SVG vectorization pipeline (preprocess → quantize → vtracer trace)

Note: vtracer 0.6.15 segfaults on Python 3.14 — run it with py -3.13.
"""
import sys, os
from pathlib import Path


def load_and_prepare(input_path):
    """Load the image and normalize the RGB of transparent pixels (keeps vtracer from exploding the path count)."""
    from PIL import Image
    import numpy as np

    img = Image.open(input_path).convert('RGBA')
    arr = np.array(img)
    print(f"  original: {img.width}x{img.height}")

    # Force the RGB of transparent/semi-transparent pixels to white.
    # Without this, vtracer treats the noisy RGB hiding under transparent areas
    # as distinct colors, which explodes the path count.
    mask = arr[:, :, 3] < 128
    arr[mask, :3] = 255
    arr[mask, 3] = 0

    transparent_pct = mask.sum() * 100 // (arr.shape[0] * arr.shape[1])
    print(f"  transparent pixels: {transparent_pct}%")

    return Image.fromarray(arr)


def remove_background(img, tolerance=60):
    """Flood-fill from the four corners (scipy) to detect the background → make it transparent (skipped for already-transparent images)."""
    import numpy as np
    from scipy.ndimage import label

    arr = np.array(img)
    h, w = arr.shape[:2]

    # Bail out if the image already has plenty of transparent pixels
    transparent_pct = (arr[:, :, 3] < 128).sum() * 100 // (h * w)
    if transparent_pct > 10:
        print(f"  already {transparent_pct}% transparent, skipping background removal")
        return img

    # Sample the background color from the four corners
    corners = [arr[0, 0, :3], arr[0, w-1, :3], arr[h-1, 0, :3], arr[h-1, w-1, :3]]
    bg_color = np.median(corners, axis=0).astype(np.uint8)
    print(f"  detected background: rgb({bg_color[0]},{bg_color[1]},{bg_color[2]})")

    diff = np.abs(arr[:, :, :3].astype(int) - bg_color.astype(int)).sum(axis=2)
    bg_mask = diff < tolerance

    labeled, num_features = label(bg_mask)
    corner_labels = set()
    for y, x in [(0, 0), (0, w-1), (h-1, 0), (h-1, w-1)]:
        if labeled[y, x] > 0:
            corner_labels.add(labeled[y, x])

    removed = 0
    for lbl in corner_labels:
        m = labeled == lbl
        removed += m.sum()
        arr[m, 3] = 0

    print(f"  background removed: {removed} px ({removed * 100 // (h * w)}%)")

    from PIL import Image as PILImage
    return PILImage.fromarray(arr)


def quantize_colors(img, n_colors=8):
    """Quantize colors, flattening gradients into flat blocks."""
    from PIL import Image as PILImage
    import numpy as np

    arr = np.array(img)
    alpha = arr[:, :, 3].copy()

    rgb = PILImage.fromarray(arr[:, :, :3])
    quantized = rgb.quantize(colors=n_colors, method=PILImage.Quantize.MEDIANCUT).convert('RGB')

    result = np.dstack([np.array(quantized), alpha])
    print(f"  quantized to {n_colors} colors")
    return PILImage.fromarray(result)


def upscale(img, scale):
    """Upscale with Pillow LANCZOS (skipped for large images)."""
    from PIL import Image
    if scale <= 1:
        print(f"  skipping upscale (scale={scale})")
        return img
    new_size = (img.width * scale, img.height * scale)
    print(f"  upscaled {scale}x: {img.width}x{img.height} → {new_size[0]}x{new_size[1]}")
    return img.resize(new_size, Image.LANCZOS)


def vectorize(img, output_path, **overrides):
    """vtracer: bitmap → vector SVG."""
    import vtracer
    import io

    params = {
        'colormode': 'color',
        'hierarchical': 'stacked',
        'mode': 'spline',
        'filter_speckle': 48,
        'color_precision': 6,
        'layer_difference': 32,
        'corner_threshold': 80,
        'length_threshold': 8.0,
        'max_iterations': 10,
        'splice_threshold': 45,
        'path_precision': 2,
    }
    params.update(overrides)

    buf = io.BytesIO()
    img.save(buf, format='PNG')
    img_bytes = buf.getvalue()

    svg_str = vtracer.convert_raw_image_to_svg(
        img_bytes=img_bytes,
        img_format='png',
        **params
    )

    Path(output_path).write_text(svg_str, encoding='utf-8')
    path_count = svg_str.count('<path')
    print(f"  generated {path_count} paths, {len(svg_str) // 1024}KB")
    return svg_str


def auto_scale(img):
    """Pick the upscale factor automatically from the image size."""
    pixels = img.width * img.height
    if pixels >= 1_000_000:  # >= 1MP, no upscale
        return 1
    elif pixels >= 250_000:  # >= 0.25MP, 2x
        return 2
    else:  # small image, 4x
        return 4


def main():
    if len(sys.argv) < 2:
        print("Usage: py -3.13 png2svg.py <input.png> [output.svg] [n_colors] [scale]")
        print()
        print("Arguments:")
        print("  input.png   input PNG file")
        print("  output.svg  output SVG path (default: same name with .svg)")
        print("  n_colors    number of quantized colors (default: 8, range 4-32)")
        print("  scale       upscale factor (default: auto, large images are not upscaled)")
        print()
        print("Note: vtracer segfaults on Python 3.14 — run it with py -3.13")
        sys.exit(1)

    input_path = sys.argv[1]
    if not os.path.exists(input_path):
        print(f"Error: file does not exist: {input_path}")
        sys.exit(1)

    stem = Path(input_path).stem
    output_path = sys.argv[2] if len(sys.argv) > 2 else f"{stem}.svg"
    n_colors = int(sys.argv[3]) if len(sys.argv) > 3 else 8
    scale_arg = sys.argv[4] if len(sys.argv) > 4 else 'auto'

    print("[1/5] Loading + cleaning transparent pixels ...")
    img = load_and_prepare(input_path)

    print("[2/5] Removing background ...")
    img = remove_background(img)

    print("[3/5] Quantizing colors ...")
    img = quantize_colors(img, n_colors)

    scale = auto_scale(img) if scale_arg == 'auto' else int(scale_arg)
    print(f"[4/5] Upscaling (scale={scale}) ...")
    img = upscale(img, scale)

    print("[5/5] vtracer vectorizing ...")
    vectorize(img, output_path)

    print(f"Done -> {output_path}")


if __name__ == '__main__':
    main()
