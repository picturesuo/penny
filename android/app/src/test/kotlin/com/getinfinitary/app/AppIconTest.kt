package com.getinfinitary.app

import android.app.Application
import android.content.ComponentName
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.PorterDuff
import android.graphics.drawable.AdaptiveIconDrawable
import android.graphics.drawable.Drawable
import androidx.compose.ui.graphics.toArgb
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import kotlin.math.abs

/**
 * INF-13687: the app named no icon, so the home screen, the app list, recent apps and Android's settings drew Android's
 * default one. The icon is read as a launcher reads it, from the installed app's own window.
 * PENN-52: the icon is the one Penny had before, a painted orange disc holding a white thought bubble with two dots
 * under it, on a paper tile.
 * PENN-57: the shortcuts under a held icon and an alert's small icon showed Infinitary's navy tile, light blue marks and
 * hexagons.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(application = Application::class, sdk = [35])
class AppIconTest {
    // Robolectric answers getApplicationIcon from a table of its own; getActivityIcon reads the manifest, as on a phone.
    private val icon: Drawable
        get() {
            val context = ApplicationProvider.getApplicationContext<Application>()
            return context.packageManager.getActivityIcon(ComponentName(context, MainActivity::class.java))
        }

    @Test fun theLauncherDrawsPennysIcon() {
        val adaptive = icon as AdaptiveIconDrawable
        val drawn = unmasked(adaptive.background, adaptive.foreground)
        // The iPhone's icon, penny/assets/app-icon.svg drawn flat at 1024 pixels.
        val expected = requireNotNull(BitmapFactory.decodeFile(System.getProperty("infinitary.appIcon")))
        assertEquals(SIZE, expected.width)
        var difference = 0L
        for (y in 0 until SIZE) for (x in 0 until SIZE) {
            val a = drawn.getPixel(x, y)
            val b = expected.getPixel(x, y)
            difference += abs(Color.red(a) - Color.red(b)) + abs(Color.green(a) - Color.green(b)) + abs(Color.blue(a) - Color.blue(b))
        }
        val mean = difference / (SIZE * SIZE * 3.0)
        println("the launcher icon differs from the app icon by $mean a channel")
        assertTrue("The launcher icon differs from the app icon by $mean a channel", mean < 2)
    }

    @Test fun aThemedIconIsTheMarkAlone() {
        val mark = (icon as AdaptiveIconDrawable).monochrome
        assertNotNull("No layer for themed icons", mark)
        // A launcher tints the layer by its alpha, so anything of the tile in it would fill the whole icon with the tint.
        mark!!.setColorFilter(Color.GREEN, PorterDuff.Mode.SRC_IN)
        val drawn = unmasked(mark)
        assertEquals("the paint above the bubble", Color.GREEN, drawn.getPixel(512, 200))
        assertEquals("the paint under the bubble", Color.GREEN, drawn.getPixel(512, 810))
        assertEquals("inside the thought bubble", Color.TRANSPARENT, drawn.getPixel(512, 460))
        assertEquals("the larger dot under the bubble", Color.TRANSPARENT, drawn.getPixel(389, 706))
        assertEquals("the smaller dot under it", Color.TRANSPARENT, drawn.getPixel(375, 787))
        assertEquals("the tile's corner", Color.TRANSPARENT, drawn.getPixel(20, 20))
    }

    @Test fun eachShortcutsTileIsInPennysColors() {
        val context = ApplicationProvider.getApplicationContext<Application>()
        for ((name, id) in mapOf("message" to R.drawable.shortcut_message, "check" to R.drawable.shortcut_check, "card" to R.drawable.shortcut_card)) {
            val icon = requireNotNull(context.getDrawable(id)) as AdaptiveIconDrawable
            assertEquals("$name: the whole tile is the theme's background", setOf(PhonePalette.Penny.background.toArgb()), solid(unmasked(icon.background)))
            assertEquals("$name: the mark is the theme's accent", setOf(PhonePalette.Penny.accent.toArgb()), solid(unmasked(icon.foreground)))
        }
    }

    // The density the picture is drawn for: at the default one its 96 pixels shrink to 24, and the mark's edges blur into its middle.
    @Config(qualifiers = "xxxhdpi")
    @Test fun anAlertsSmallIconIsPennysMark() {
        val context = ApplicationProvider.getApplicationContext<Application>()
        val icon = requireNotNull(context.getDrawable(R.drawable.card_alert))
        assertEquals("Android's 24dp for a small icon", (24 * context.resources.displayMetrics.density).toInt(), icon.intrinsicWidth)
        // The status bar tints the icon by its alpha, like a themed icon.
        icon.setColorFilter(Color.GREEN, PorterDuff.Mode.SRC_IN)
        val drawn = Bitmap.createBitmap(SIZE, SIZE, Bitmap.Config.ARGB_8888)
        icon.setBounds(0, 0, SIZE, SIZE)
        icon.draw(Canvas(drawn))
        // Where scripts/render-phone-icon.mjs frames the mark: 848 of the app icon's own units across, from (88, 86).
        fun at(x: Int, y: Int) = Color.alpha(drawn.getPixel((x - 88) * SIZE / 848, (y - 86) * SIZE / 848))
        assertEquals("the paint above the bubble", 255, at(512, 200))
        assertEquals("the paint under the bubble", 255, at(512, 810))
        // Infinitary's two hexagons match this mark at the other points: they left the disc's sides empty and crossed the bubble's top.
        assertEquals("the disc's left side", 255, at(165, 512))
        assertEquals("the disc's right side", 255, at(860, 512))
        assertEquals("the top of the thought bubble's inside", 0, at(512, 363))
        assertEquals("inside the thought bubble", 0, at(512, 460))
        assertEquals("the larger dot under the bubble", 0, at(389, 706))
        assertEquals("the icon's corner", 0, at(100, 100))
    }

    /** The colors a picture's fully opaque pixels hold; a mark's soft edges are left out. */
    private fun solid(picture: Bitmap): Set<Int> {
        val pixels = IntArray(picture.width * picture.height)
        picture.getPixels(pixels, 0, picture.width, 0, 0, picture.width, picture.height)
        return pixels.filter { Color.alpha(it) == 255 }.toSet()
    }

    /** The layers' middle 72 of 108 dp, which is what every mask cuts from, at the app icon's own 1024 pixels. */
    private fun unmasked(vararg layers: Drawable): Bitmap {
        val bitmap = Bitmap.createBitmap(SIZE, SIZE, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        val margin = SIZE / 4
        for (layer in layers) {
            layer.setBounds(-margin, -margin, SIZE + margin, SIZE + margin)
            layer.draw(canvas)
        }
        return bitmap
    }

    private companion object {
        const val SIZE = 1024
    }
}
