// Builds the icons of the view "FML" (VSCODE-F-5): one PNG per OpenFlexo nature of the request fml/outline of the server, copied from the
// icons of OpenFlexo (FMLIconLibrary and FMLRTIconLibrary of flexo-ui, in openflexo-ui), with the markers composed as IconFactory does
// (a marker drawn over the icon at its position, the image enlarged when it goes beyond). Standard library only, run with a JDK 17 or later:
//
//   java scripts/MakeFMLIcons.java <GIT-3.0 directory>
//
// As FMLIconLibrary.iconForObject: a concept may be abstract (icons/fml/FlexoConcept-abstract.png); a behaviour is abstract, overrides
// another one, or else gets the marker "empty" (<nature>.png, <nature>-abstract.png, <nature>-overrides.png); a property may override another
// one (<nature>-overrides.png). All the icons are drawn on one canvas, the size of the largest (markers enlarge an icon), so that VS Code,
// which scales an icon to its width, draws them at the same scale. The generated images are committed: run it again when an icon of
// OpenFlexo changes. The Eclipse plug-in (ECLIPSE-F-4) has the same images: they are written there too when openflexo-eclipse is in the directory.

import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.File;
import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import javax.imageio.ImageIO;

public class MakeFMLIcons {

	static final String VPM = "Icons/Model/VPM/";
	static final String VE = "Icons/Model/VE/";
	static final String MARKERS = "Icons/Model/VPM/Markers/";
	static final String UTILS_MARKERS = "Icons/Utils/Markers/";

	static final Set<String> BEHAVIOURS = Set.of("CreationScheme", "ActionScheme", "DeletionScheme", "SynchronizationScheme", "CloningScheme",
			"NavigationScheme", "EventListener", "FlexoBehaviour");
	static final Set<String> PROPERTIES = Set.of("ModelSlot", "PrimitiveRole.String", "PrimitiveRole.Date", "PrimitiveRole.Integer",
			"PrimitiveRole.Long", "PrimitiveRole.Float", "PrimitiveRole.Double", "PrimitiveRole.Boolean", "PrimitiveRole.Unknown",
			"FlexoConceptInstanceRole", "FMLVariable", "FlexoRole", "ExpressionProperty", "GetProperty", "AbstractProperty", "FlexoProperty");

	public static void main(String[] args) throws IOException {
		if (args.length != 1) {
			System.err.println("Usage: java scripts/MakeFMLIcons.java <GIT-3.0 directory>");
			System.exit(2);
		}
		File icons = new File(args[0], "openflexo-ui/flexo-ui/src/main/resources");
		File target = new File(args[0], "openflexo-vscode/icons/fml");
		target.mkdirs();
		File eclipse = new File(args[0], "openflexo-eclipse/plugins/org.openflexo.eclipse.fml/icons/fml");

		// nature -> icon of FMLIconLibrary (as iconForObject chooses it), and its marker if any
		Map<String, String[]> natures = new LinkedHashMap<>();
		natures.put("VirtualModel", new String[] { VPM + "VirtualModel_16x16.png" });
		natures.put("FlexoConcept", new String[] { VPM + "FlexoConcept.png" });
		natures.put("FlexoEnum", new String[] { VPM + "FlexoEnum_16x16.png" });
		natures.put("FlexoEnumValue", new String[] { VPM + "FlexoEnumValue_16x16.png" });
		natures.put("FlexoEvent", new String[] { VPM + "EventIcon.png" });
		natures.put("ModelSlot", new String[] { VPM + "ModelSlot.png" });
		natures.put("PrimitiveRole.String", new String[] { VPM + "StringPrimitiveIcon.gif" });
		natures.put("PrimitiveRole.Date", new String[] { VPM + "DatePrimitiveIcon.png" });
		natures.put("PrimitiveRole.Integer", new String[] { VPM + "IntegerPrimitiveIcon.gif" });
		natures.put("PrimitiveRole.Long", new String[] { VPM + "IntegerPrimitiveIcon.gif" });
		natures.put("PrimitiveRole.Float", new String[] { VPM + "DoublePrimitiveIcon.gif" });
		natures.put("PrimitiveRole.Double", new String[] { VPM + "DoublePrimitiveIcon.gif" });
		natures.put("PrimitiveRole.Boolean", new String[] { VPM + "BooleanPrimitiveIcon.gif" });
		natures.put("PrimitiveRole.Unknown", new String[] { VE + "UnknownIcon.gif" });
		natures.put("FlexoConceptInstanceRole", new String[] { VE + "FlexoConceptInstance_16x16.png" });
		natures.put("FMLVariable", new String[] { VPM + "JavaRoleIcon.png" });
		natures.put("FlexoRole", new String[] { VPM + "FlexoRole.png" });
		natures.put("ExpressionProperty", new String[] { VPM + "ExpressionActionIcon.png", MARKERS + "Property.png", "8", "8" });
		natures.put("GetProperty", new String[] { VPM + "FlexoBehaviour.png", MARKERS + "Property.png", "8", "8" });
		natures.put("AbstractProperty", new String[] { VPM + "FlexoRole.png", MARKERS + "Abstract.png", "14", "0" });
		natures.put("FlexoProperty", new String[] { VPM + "FlexoRole.png" });
		natures.put("CreationScheme", new String[] { VPM + "CreationSchemeIcon.png" });
		natures.put("ActionScheme", new String[] { VPM + "ActionSchemeIcon.png" });
		natures.put("DeletionScheme", new String[] { VPM + "DeletionSchemeIcon.png" });
		// The icon of the VirtualModel with the marker "sync", as iconForObject draws it (not SynchronizationSchemeIcon.png)
		natures.put("SynchronizationScheme", new String[] { VPM + "VirtualModel_16x16.png", UTILS_MARKERS + "Sync.png", "10", "7" });
		natures.put("CloningScheme", new String[] { VPM + "CloningSchemeIcon.png" });
		natures.put("NavigationScheme", new String[] { VPM + "NavigationSchemeIcon.png" });
		natures.put("EventListener", new String[] { VPM + "ActionSchemeIcon.png", UTILS_MARKERS + "Notify.png", "6", "0" });
		natures.put("FlexoBehaviour", new String[] { VPM + "FlexoBehaviour.png" });

		BufferedImage abstractMarker = read(new File(icons, MARKERS + "Abstract.png"));
		BufferedImage overridesMarker = read(new File(icons, MARKERS + "Overrides.png"));
		BufferedImage emptyMarker = read(new File(icons, MARKERS + "Empty.png"));
		Map<String, BufferedImage> images = new LinkedHashMap<>();
		for (Map.Entry<String, String[]> entry : natures.entrySet()) {
			String nature = entry.getKey();
			String[] spec = entry.getValue();
			BufferedImage image = read(new File(icons, spec[0]));
			if (spec.length > 1) {
				image = mark(image, read(new File(icons, spec[1])), Integer.parseInt(spec[2]), Integer.parseInt(spec[3]));
			}
			if (BEHAVIOURS.contains(nature)) {
				// FMLIconLibrary.ABSTRACT_MARKER (14, 0), OVERRIDES_MARKER (14, 10), EMPTY_MARKER (14, 0)
				images.put(nature, mark(image, emptyMarker, 14, 0));
				images.put(nature + "-abstract", mark(image, abstractMarker, 14, 0));
				images.put(nature + "-overrides", mark(image, overridesMarker, 14, 10));
			}
			else if (nature.equals("FlexoConcept")) {
				images.put(nature, image);
				images.put(nature + "-abstract", mark(image, abstractMarker, 14, 0));
			}
			else if (PROPERTIES.contains(nature)) {
				images.put(nature, image);
				images.put(nature + "-overrides", mark(image, overridesMarker, 14, 10));
			}
			else {
				images.put(nature, image);
			}
		}
		// One canvas for all, the size of the largest
		int width = 0;
		int height = 0;
		for (BufferedImage image : images.values()) {
			width = Math.max(width, image.getWidth());
			height = Math.max(height, image.getHeight());
		}
		for (Map.Entry<String, BufferedImage> entry : images.entrySet()) {
			BufferedImage canvas = new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB);
			Graphics2D g = canvas.createGraphics();
			g.drawImage(entry.getValue(), 0, 0, null);
			g.dispose();
			write(canvas, new File(target, entry.getKey() + ".png"));
			if (eclipse.isDirectory()) {
				write(canvas, new File(eclipse, entry.getKey() + ".png"));
			}
		}
		System.out.println(images.size() + " icons of " + width + " x " + height);
	}

	/** As IconFactory.mergeImageIcon: the marker drawn over the image at its position, the image enlarged when it goes beyond */
	static BufferedImage mark(BufferedImage image, BufferedImage marker, int x, int y) {
		int width = Math.max(image.getWidth(), x + marker.getWidth());
		int height = Math.max(image.getHeight(), y + marker.getHeight());
		BufferedImage result = new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB);
		Graphics2D g = result.createGraphics();
		g.drawImage(image, 0, 0, null);
		g.drawImage(marker, x, y, null);
		g.dispose();
		return result;
	}

	static BufferedImage read(File file) throws IOException {
		BufferedImage image = ImageIO.read(file);
		if (image == null) {
			throw new IOException("Not an image: " + file);
		}
		return image;
	}

	static void write(BufferedImage image, File file) throws IOException {
		ImageIO.write(image, "png", file);
		System.out.println("Written " + file.getName());
	}
}
