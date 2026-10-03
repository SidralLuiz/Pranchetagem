package com.example.myfirstappp.util

import android.content.Context
import android.graphics.Bitmap
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
import com.example.myfirstappp.data.Player
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlinx.coroutines.suspendCancellableCoroutine
import java.io.BufferedReader
import java.io.InputStreamReader
import kotlin.coroutines.resume

object LineupParser {

    suspend fun parseUri(context: Context, uri: Uri): Pair<String, List<Player>> {
        val rawText = try {
            val mimeType = context.contentResolver.getType(uri) ?: ""
            when {
                mimeType.contains("image") -> parseImageUri(context, uri)
                mimeType.contains("pdf") -> parsePdfUri(context, uri)
                else -> parseTextUri(context, uri)
            }
        } catch (_: Throwable) {
            try {
                parseImageUri(context, uri)
            } catch (_: Throwable) {
                parseTextUri(context, uri)
            }
        }

        val players = parseTextToPlayers(rawText)
        return Pair(rawText, players)
    }

    private suspend fun parseImageUri(context: Context, uri: Uri): String {
        return extractTextFromImageUri(context, uri)
    }

    private suspend fun parsePdfUri(context: Context, uri: Uri): String {
        val fullText = StringBuilder()
        var pfd: ParcelFileDescriptor? = null
        var pdfRenderer: PdfRenderer? = null

        try {
            pfd = context.contentResolver.openFileDescriptor(uri, "r") ?: return ""
            pdfRenderer = PdfRenderer(pfd)

            val pageCount = minOf(pdfRenderer.pageCount, 5)

            for (i in 0 until pageCount) {
                val page = pdfRenderer.openPage(i)
                
                // Evita OutOfMemoryError redimensionando de forma segura
                val maxDim = 1024f
                val scale = minOf(1.5f, maxDim / maxOf(page.width, page.height))
                val targetW = (page.width * scale).toInt().coerceAtLeast(1)
                val targetH = (page.height * scale).toInt().coerceAtLeast(1)

                val bitmap = Bitmap.createBitmap(targetW, targetH, Bitmap.Config.ARGB_8888)
                page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                page.close()

                val text = extractTextFromBitmap(bitmap)
                bitmap.recycle()
                fullText.append(text).append("\n")
            }
        } catch (e: Throwable) {
            e.printStackTrace()
        } finally {
            try {
                pdfRenderer?.close()
                pfd?.close()
            } catch (_: Throwable) {}
        }

        return fullText.toString()
    }

    private fun parseTextUri(context: Context, uri: Uri): String {
        return try {
            val inputStream = context.contentResolver.openInputStream(uri) ?: return ""
            val reader = BufferedReader(InputStreamReader(inputStream))
            val text = reader.readText()
            reader.close()
            text
        } catch (_: Throwable) {
            ""
        }
    }

    private suspend fun extractTextFromImageUri(context: Context, uri: Uri): String = suspendCancellableCoroutine { continuation ->
        try {
            val image = InputImage.fromFilePath(context, uri)
            val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)

            recognizer.process(image)
                .addOnSuccessListener { visionText ->
                    if (continuation.isActive) continuation.resume(visionText.text)
                }
                .addOnFailureListener {
                    if (continuation.isActive) continuation.resume("")
                }
        } catch (_: Throwable) {
            if (continuation.isActive) continuation.resume("")
        }
    }

    private suspend fun extractTextFromBitmap(bitmap: Bitmap): String = suspendCancellableCoroutine { continuation ->
        try {
            val image = InputImage.fromBitmap(bitmap, 0)
            val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)

            recognizer.process(image)
                .addOnSuccessListener { visionText ->
                    if (continuation.isActive) continuation.resume(visionText.text)
                }
                .addOnFailureListener {
                    if (continuation.isActive) continuation.resume("")
                }
        } catch (_: Throwable) {
            if (continuation.isActive) continuation.resume("")
        }
    }

    // Parser ultra flexível para linhas de texto / CSV / Súmulas
    fun parseTextToPlayers(rawText: String): List<Player> {
        if (rawText.isBlank()) return emptyList()

        val lines = rawText.split("\n", "\r", ";")
        val players = mutableListOf<Player>()
        var autoNumber = 1
        var isReadingReservas = false

        val ignoredWords = listOf("escalacao", "escalação", "tecnico", "técnico", "time", "equipe", "jogadores")

        for (line in lines) {
            val trimmed = line.trim()
            if (trimmed.length < 2) continue

            // Detectar início da seção de reservas/banco
            if (trimmed.contains("reserva", ignoreCase = true) || trimmed.contains("banco", ignoreCase = true) || trimmed.contains("suplente", ignoreCase = true)) {
                isReadingReservas = true
                continue
            }

            // Ignorar linhas de cabeçalho comuns
            if (ignoredWords.any { trimmed.contains(it, ignoreCase = true) }) continue

            val isGoalKeeper = trimmed.contains("Goleiro", ignoreCase = true) ||
                    trimmed.contains("Goleira", ignoreCase = true) ||
                    trimmed.contains("GK", ignoreCase = true) ||
                    trimmed.contains("GOL", ignoreCase = true)

            // Buscar número na linha (1 a 99)
            val numberMatch = Regex("""\b(\d{1,2})\b""").find(trimmed)
            val number = numberMatch?.groupValues?.get(1)?.toIntOrNull()

            // Remover o número encontrado e termos de posição para isolar o NOME
            var name = trimmed
            if (numberMatch != null) {
                name = name.replaceFirst(numberMatch.value, "")
            }
            name = name.replace(Regex("""[-–.#,()\[\]]"""), " ")
                .replace("Goleiro", "", ignoreCase = true)
                .replace("Goleira", "", ignoreCase = true)
                .replace("GK", "", ignoreCase = true)
                .replace("GOL", "", ignoreCase = true)
                .replace("Lateral", "", ignoreCase = true)
                .replace("Direito", "", ignoreCase = true)
                .replace("Direita", "", ignoreCase = true)
                .replace("Esquerdo", "", ignoreCase = true)
                .replace("Esquerda", "", ignoreCase = true)
                .replace("Zagueiro", "", ignoreCase = true)
                .replace("Volante", "", ignoreCase = true)
                .replace("Médio", "", ignoreCase = true)
                .replace("Medio", "", ignoreCase = true)
                .replace("Centro", "", ignoreCase = true)
                .replace("Atacante", "", ignoreCase = true)
                .replace("Avançado", "", ignoreCase = true)
                .replace("Avancado", "", ignoreCase = true)
                .replace("Ponta", "", ignoreCase = true)
                .replace("Extremo", "", ignoreCase = true)
                .replace("Pivô", "", ignoreCase = true)
                .replace("Pivo", "", ignoreCase = true)
                .replace("Capitão", "", ignoreCase = true)
                .replace("Capitao", "", ignoreCase = true)
                .trim()

            // Se sobrou um nome válido
            if (name.length >= 2) {
                var num = number ?: autoNumber++
                if (isGoalKeeper && number == null) {
                    num = 1
                }

                players.add(
                    Player(
                        name = name.lowercase().split(" ").joinToString(" ") { word -> word.replaceFirstChar { it.uppercase() } },
                        number = num,
                        isSubstitute = isReadingReservas
                    )
                )
            }
        }

        // Se identificou um goleiro, coloca ele na primeira posição (índice 0)
        val gkIndex = players.indexOfFirst { it.number == 1 || it.name.contains("Gol", true) }
        if (gkIndex > 0) {
            val gk = players.removeAt(gkIndex)
            players.add(0, gk)
        }

        return players
    }
}
