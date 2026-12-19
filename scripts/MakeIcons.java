// Builds the icons of the extensions (256 x 256 PNG): the Openflexo logo for the FML extension, and the Openflexo logo with the icon
// of the technology in a badge for each adapter extension. Standard library only (ImageIO, Graphics2D), run with a JDK 17 or later:
//
//   java scripts/MakeIcons.java <GIT-3.0 directory>
//
// It reads the images from the sibling repositories (website for the Openflexo logo, the -ui module of each adapter for its icon; CSV,
// whose only icon is 32 x 32, and DocX, whose icon is the logo of a commercial product (a trademark, not to be shown in the
// Marketplace), get a badge with their name drawn instead) and
// writes icon.png at the root of this repository and in adapters/<name>/. The generated images are committed: run it again when a
// source image changes.

import java.awt.AlphaComposite;
import java.awt.BasicStroke;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.geom.Ellipse2D;
import java.awt.image.BufferedImage;
import java.io.File;
import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Map;
import javax.imageio.ImageIO;

public class MakeIcons {

	static final int SIZE = 256;
	// The badge: a white disc in the lower right corner, over the logo
	static final int BADGE = 136;
	static final int BADGE_MARGIN = 2;
	static final int BADGE_ICON = 92;

	public static void main(String[] args) throws IOException {
		if (args.length != 1) {
			System.err.println("Usage: java scripts/MakeIcons.java <GIT-3.0 directory>");
			System.exit(2);
		}
		File workspace = new File(args[0]);
		File repository = new File(workspace, "openflexo-vscode");
		BufferedImage logo = read(new File(workspace, "website/static/img/logo.png"));

		write(base(logo), new File(repository, "icon.png"));

		// adapter extension -> icon of its technology, the largest one available
		Map<String, String> technologies = new LinkedHashMap<>();
		technologies.put("json", "openflexo-json/json-ta-ui/src/main/resources/Icons/json-ta-128x128.png");
		// The only CSV icon is 32 x 32, blurred once enlarged: its name, drawn
		technologies.put("csv", "text:CSV:1E7E45");
		// The icon of docx-ta-ui is the logo of Word, a trademark: a neutral label, in a blue of its own
		technologies.put("docx", "text:DOCX:35618C");
		technologies.put("owl", "website/static/img/components/ta/owl_ta/OWL128x128.png");
		for (Map.Entry<String, String> technology : technologies.entrySet()) {
			BufferedImage icon = base(logo);
			String source = technology.getValue();
			if (source.startsWith("text:")) {
				// text:<label>:<RRGGBB colour of the rectangle>
				String[] parts = source.split(":");
				badge(icon, label(parts[1], new Color(Integer.parseInt(parts[2], 16))));
			}
			else {
				badge(icon, read(new File(workspace, source)));
			}
			write(icon, new File(repository, "adapters/" + technology.getKey() + "/icon.png"));
		}
	}

	/**
	 * A label as the icon of a technology: its name in white bold letters on a coloured rounded rectangle, at the size of a badge icon
	 */
	static BufferedImage label(String text, Color colour) {
		BufferedImage image = new BufferedImage(BADGE_ICON, BADGE_ICON, BufferedImage.TYPE_INT_ARGB);
		Graphics2D g = graphics(image);
		g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
		int height = 46;
		int top = (BADGE_ICON - height) / 2;
		g.setColor(colour);
		g.fill(new java.awt.geom.RoundRectangle2D.Double(0, top, BADGE_ICON, height, 14, 14));
		// The largest bold sans-serif font whose text fits the rectangle with a margin
		java.awt.Font font = new java.awt.Font(java.awt.Font.SANS_SERIF, java.awt.Font.BOLD, 40);
		java.awt.FontMetrics metrics = g.getFontMetrics(font);
		while (metrics.stringWidth(text) > BADGE_ICON - 14 || metrics.getAscent() > height - 8) {
			font = font.deriveFont(font.getSize2D() - 1f);
			metrics = g.getFontMetrics(font);
		}
		g.setFont(font);
		g.setColor(Color.WHITE);
		int x = (BADGE_ICON - metrics.stringWidth(text)) / 2;
		// Capital letters: centred on their ascent, without the descent
		int y = top + (height + metrics.getAscent() - metrics.getDescent()) / 2;
		g.drawString(text, x, y);
		g.dispose();
		return image;
	}

	static BufferedImage read(File file) throws IOException {
		BufferedImage image = ImageIO.read(file);
		if (image == null) {
			throw new IOException("Not an image: " + file);
		}
		return image;
	}

	static Graphics2D graphics(BufferedImage image) {
		Graphics2D g = image.createGraphics();
		g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
		g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
		g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
		return g;
	}

	/**
	 * An image scaled down in steps of at most a half, then to its size: better than one bicubic step for a large reduction
	 */
	static BufferedImage scaled(BufferedImage source, int size) {
		BufferedImage current = source;
		int width = source.getWidth();
		while (width / 2 > size) {
			width /= 2;
			current = resize(current, width);
		}
		return resize(current, size);
	}

	static BufferedImage resize(BufferedImage source, int size) {
		BufferedImage target = new BufferedImage(size, size, BufferedImage.TYPE_INT_ARGB);
		Graphics2D g = graphics(target);
		g.drawImage(source, 0, 0, size, size, null);
		g.dispose();
		return target;
	}

	static BufferedImage base(BufferedImage logo) {
		return scaled(logo, SIZE);
	}

	static void badge(BufferedImage icon, BufferedImage technology) {
		Graphics2D g = graphics(icon);
		int x = SIZE - BADGE - BADGE_MARGIN;
		int y = SIZE - BADGE - BADGE_MARGIN;
		Ellipse2D disc = new Ellipse2D.Double(x, y, BADGE, BADGE);
		// A ring of transparency around the disc separates it from the logo
		g.setComposite(AlphaComposite.Clear);
		g.fill(new Ellipse2D.Double(x - 5, y - 5, BADGE + 10, BADGE + 10));
		g.setComposite(AlphaComposite.SrcOver);
		g.setColor(Color.WHITE);
		g.fill(disc);
		g.setColor(new Color(0xD6, 0xD8, 0xDA));
		g.setStroke(new BasicStroke(4f));
		g.draw(new Ellipse2D.Double(x + 2, y + 2, BADGE - 4, BADGE - 4));
		BufferedImage scaledIcon = technology.getWidth() >= BADGE_ICON ? scaled(technology, BADGE_ICON) : resize(technology, BADGE_ICON);
		int offset = (BADGE - BADGE_ICON) / 2;
		g.drawImage(scaledIcon, x + offset, y + offset, null);
		g.dispose();
	}

	static void write(BufferedImage image, File file) throws IOException {
		file.getParentFile().mkdirs();
		ImageIO.write(image, "png", file);
		System.out.println("Written " + file);
	}
}
