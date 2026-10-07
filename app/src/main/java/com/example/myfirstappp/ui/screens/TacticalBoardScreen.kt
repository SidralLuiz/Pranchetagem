package com.example.myfirstappp.ui.screens

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.ShowChart
import androidx.compose.material.icons.automirrored.filled.TrendingFlat
import androidx.compose.material.icons.automirrored.filled.Undo
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.myfirstappp.data.Sport
import com.example.myfirstappp.viewmodel.MatchViewModel
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.sin

enum class BoardTool { MOVE_PIECES, PENCIL, ARROW, LINE, ERASER }

data class TacticalPath(
    val points: List<Offset>,
    val color: Color,
    val strokeWidth: Float = 6f,
    val isArrow: Boolean = false,
    val isLine: Boolean = false
)

data class MovablePiece(
    val id: String,
    val name: String,
    val number: Int,
    val isHome: Boolean,
    var xPercent: Float,
    var yPercent: Float
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TacticalBoardScreen(
    viewModel: MatchViewModel,
    onNavigateBack: () -> Unit,
    onNavigateToAuth: () -> Unit
) {
    val currentMatch by viewModel.currentMatch.collectAsState()
    val currentUser by viewModel.currentUser.collectAsState()

    var selectedSport by remember { mutableStateOf(currentMatch?.sport ?: Sport.FOOTBALL) }
    var matchModePlayers by remember { mutableStateOf(11) } // 3, 4, 5, 7, 11

    var activeTool by remember { mutableStateOf(BoardTool.MOVE_PIECES) }
    var activeColor by remember { mutableStateOf(Color(0xFFFFD700)) } // Amarelo Dourado Padrão

    var paths by remember { mutableStateOf(listOf<TacticalPath>()) }
    var currentPoints by remember { mutableStateOf(listOf<Offset>()) }

    var homeFormation by remember { mutableStateOf(currentMatch?.homeTeam?.formation ?: "4-3-3") }
    var awayFormation by remember { mutableStateOf(currentMatch?.awayTeam?.formation ?: "4-3-3") }

    var selectedPieceForSub by remember { mutableStateOf<MovablePiece?>(null) }
    var showFormationsDialog by remember { mutableStateOf(false) }

    // Inicializar peças dos jogadores conforme o modo (3x3, 4x4, 5x5, 7x7, 11x11)
    var pieces by remember(selectedSport, matchModePlayers) {
        val startersCount = matchModePlayers
        val list = mutableListOf<MovablePiece>()

        // Time Visitante (Topo)
        val awayStarters = currentMatch?.awayTeam?.starters ?: emptyList()
        for (i in 0 until startersCount) {
            val player = awayStarters.getOrNull(i)
            val pos = getFormationPosition(i, isHome = false, formation = awayFormation, sport = selectedSport, totalPlayersCount = matchModePlayers)
            list.add(
                MovablePiece(
                    id = player?.id ?: "away_$i",
                    name = player?.name ?: "V${i + 1}",
                    number = player?.number ?: (i + 1),
                    isHome = false,
                    xPercent = pos.first,
                    yPercent = pos.second
                )
            )
        }

        // Time da Casa (Baixo)
        val homeStarters = currentMatch?.homeTeam?.starters ?: emptyList()
        for (i in 0 until startersCount) {
            val player = homeStarters.getOrNull(i)
            val pos = getFormationPosition(i, isHome = true, formation = homeFormation, sport = selectedSport, totalPlayersCount = matchModePlayers)
            list.add(
                MovablePiece(
                    id = player?.id ?: "home_$i",
                    name = player?.name ?: "C${i + 1}",
                    number = player?.number ?: (i + 1),
                    isHome = true,
                    xPercent = pos.first,
                    yPercent = pos.second
                )
            )
        }

        mutableStateOf(list)
    }

    val currentPieces by rememberUpdatedState(pieces)

    fun applyFormation(isHome: Boolean, newFormation: String) {
        val startersCount = matchModePlayers
        pieces = pieces.mapIndexed { index, piece ->
            if (piece.isHome == isHome) {
                val teamIndex = if (isHome) {
                    val homeOffset = pieces.indexOfFirst { it.isHome }
                    if (homeOffset >= 0) index - homeOffset else 0
                } else index
                val pos = getFormationPosition(teamIndex.coerceIn(0, startersCount - 1), isHome = isHome, formation = newFormation, sport = selectedSport, totalPlayersCount = matchModePlayers)
                piece.copy(xPercent = pos.first, yPercent = pos.second)
            } else piece
        }.toMutableList()
    }

    val pitchColor = when (selectedSport) {
        Sport.BASKETBALL -> Color(0xFFD68A59) // Madeira
        Sport.FUTSAL -> Color(0xFF0288D1) // Azul
        else -> Color(0xFF2E7D32) // Verde
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("📋 Lousa Tática", fontWeight = FontWeight.Bold) },
                navigationIcon = {
                    IconButton(onClick = onNavigateBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Voltar para Início")
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.background,
                    titleContentColor = MaterialTheme.colorScheme.onBackground
                ),
                actions = {
                    // Botão Desfazer (Undo)
                    IconButton(
                        onClick = { if (paths.isNotEmpty()) paths = paths.dropLast(1) },
                        enabled = paths.isNotEmpty()
                    ) {
                        Icon(
                            Icons.AutoMirrored.Filled.Undo,
                            contentDescription = "Desfazer Desenho",
                            tint = if (paths.isNotEmpty()) MaterialTheme.colorScheme.primary else Color.Gray
                        )
                    }

                    // Botão Mudar Formações e Modos Táticos
                    IconButton(onClick = { showFormationsDialog = true }) {
                        Icon(Icons.Default.GridOn, contentDescription = "Formação Tática")
                    }

                    // Botão Limpar Desenhos
                    IconButton(onClick = { paths = emptyList() }) {
                        Icon(Icons.Default.Delete, contentDescription = "Limpar Desenhos", tint = MaterialTheme.colorScheme.error)
                    }

                    // Botão Resetar Posições
                    IconButton(onClick = {
                        applyFormation(isHome = true, homeFormation)
                        applyFormation(isHome = false, awayFormation)
                    }) {
                        Icon(Icons.Default.Refresh, contentDescription = "Resetar Posições")
                    }
                }
            )
        },
        bottomBar = {
            NavigationBar {
                NavigationBarItem(
                    selected = false,
                    onClick = onNavigateBack,
                    icon = { Icon(Icons.Default.Sports, contentDescription = "Partidas") },
                    label = { Text("Partidas") }
                )
                NavigationBarItem(
                    selected = true,
                    onClick = { /* Já na Lousa Tática */ },
                    icon = { Icon(Icons.Default.Edit, contentDescription = "Lousa Tática") },
                    label = { Text("Lousa Tática") }
                )
                NavigationBarItem(
                    selected = false,
                    onClick = onNavigateToAuth,
                    icon = { Icon(Icons.Default.AccountCircle, contentDescription = "Perfil / Login") },
                    label = { Text(if (currentUser != null) "Perfil" else "Entrar") }
                )
            }
        }
    ) { paddingValues ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
                .padding(horizontal = 8.dp)
        ) {
            // Barra de Ferramentas Estilo Excalidraw
            Card(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 4.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)
            ) {
                Column(modifier = Modifier.padding(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceEvenly,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        // Botões de Ferramentas
                        IconButton(
                            onClick = { activeTool = BoardTool.MOVE_PIECES },
                            colors = if (activeTool == BoardTool.MOVE_PIECES) IconButtonDefaults.iconButtonColors(containerColor = MaterialTheme.colorScheme.primaryContainer) else IconButtonDefaults.iconButtonColors()
                        ) {
                            Icon(Icons.Default.TouchApp, contentDescription = "Mover Jogadores")
                        }

                        IconButton(
                            onClick = { activeTool = BoardTool.PENCIL },
                            colors = if (activeTool == BoardTool.PENCIL) IconButtonDefaults.iconButtonColors(containerColor = MaterialTheme.colorScheme.primaryContainer) else IconButtonDefaults.iconButtonColors()
                        ) {
                            Icon(Icons.Default.Edit, contentDescription = "Lápis / Riscador")
                        }

                        IconButton(
                            onClick = { activeTool = BoardTool.ARROW },
                            colors = if (activeTool == BoardTool.ARROW) IconButtonDefaults.iconButtonColors(containerColor = MaterialTheme.colorScheme.primaryContainer) else IconButtonDefaults.iconButtonColors()
                        ) {
                            Icon(Icons.AutoMirrored.Filled.TrendingFlat, contentDescription = "Seta Tática")
                        }

                        IconButton(
                            onClick = { activeTool = BoardTool.LINE },
                            colors = if (activeTool == BoardTool.LINE) IconButtonDefaults.iconButtonColors(containerColor = MaterialTheme.colorScheme.primaryContainer) else IconButtonDefaults.iconButtonColors()
                        ) {
                            Icon(Icons.AutoMirrored.Filled.ShowChart, contentDescription = "Linha")
                        }

                        IconButton(
                            onClick = { activeTool = BoardTool.ERASER },
                            colors = if (activeTool == BoardTool.ERASER) IconButtonDefaults.iconButtonColors(containerColor = MaterialTheme.colorScheme.primaryContainer) else IconButtonDefaults.iconButtonColors()
                        ) {
                            Icon(Icons.Default.AutoFixNormal, contentDescription = "Borracha")
                        }
                    }

                    // Paleta de Cores
                    if (activeTool != BoardTool.MOVE_PIECES && activeTool != BoardTool.ERASER) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.Center,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            val colorsList = listOf(
                                Color(0xFFFFD700), // Amarelo
                                Color(0xFFFF3B30), // Vermelho
                                Color.White,       // Branco
                                Color(0xFF007AFF), // Azul
                                Color(0xFF34C759), // Verde
                                Color.Black        // Preto
                            )

                            colorsList.forEach { color ->
                                Box(
                                    modifier = Modifier
                                        .size(28.dp)
                                        .padding(2.dp)
                                        .clip(CircleShape)
                                        .background(color)
                                        .border(
                                            width = if (activeColor == color) 3.dp else 1.dp,
                                            color = if (activeColor == color) MaterialTheme.colorScheme.primary else Color.Gray,
                                            shape = CircleShape
                                        )
                                        .clickable { activeColor = color }
                                )
                                Spacer(modifier = Modifier.width(8.dp))
                            }
                        }
                    }
                }
            }

            // Quadro do Campo com Interatividade (Desenho + Arraste de Peças)
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f)
                    .clip(RoundedCornerShape(16.dp))
                    .background(pitchColor)
                    .padding(8.dp)
            ) {
                SportsPitch(selectedSport)

                BoxWithConstraints(
                    modifier = Modifier
                        .fillMaxSize()
                        .pointerInput(activeTool, activeColor) {
                            if (activeTool != BoardTool.MOVE_PIECES) {
                                detectDragGestures(
                                    onDragStart = { offset ->
                                        currentPoints = listOf(offset)
                                    },
                                    onDrag = { change, _ ->
                                        change.consume()
                                        currentPoints = currentPoints + change.position
                                    },
                                    onDragEnd = {
                                        if (currentPoints.isNotEmpty()) {
                                            if (activeTool == BoardTool.ERASER) {
                                                // Borracha apaga caminhos próximos
                                                paths = paths.filterNot { path ->
                                                    path.points.any { p ->
                                                        currentPoints.any { cp -> (p - cp).getDistance() < 40f }
                                                    }
                                                }
                                            } else {
                                                paths = paths + TacticalPath(
                                                    points = currentPoints,
                                                    color = activeColor,
                                                    strokeWidth = 8f,
                                                    isArrow = activeTool == BoardTool.ARROW,
                                                    isLine = activeTool == BoardTool.LINE
                                                )
                                            }
                                        }
                                        currentPoints = emptyList()
                                    }
                                )
                            }
                        }
                ) {
                    val wPx = constraints.maxWidth.toFloat()
                    val hPx = constraints.maxHeight.toFloat()

                    // Desenho de Linhas e Caminhos na Lousa
                    Canvas(modifier = Modifier.fillMaxSize()) {
                        paths.forEach { pathData ->
                            drawTacticalPath(pathData)
                        }

                        if (currentPoints.isNotEmpty()) {
                            if (activeTool == BoardTool.ERASER) {
                                currentPoints.forEach { point ->
                                    drawCircle(Color.Red.copy(alpha = 0.5f), radius = 25f, center = point)
                                }
                            } else {
                                drawTacticalPath(
                                    TacticalPath(
                                        points = currentPoints,
                                        color = activeColor,
                                        strokeWidth = 8f,
                                        isArrow = activeTool == BoardTool.ARROW,
                                        isLine = activeTool == BoardTool.LINE
                                    )
                                )
                            }
                        }
                    }

                    // Renderizar Peças dos Jogadores (Móveis)
                    pieces.forEachIndexed { index, piece ->
                        val teamColor = if (piece.isHome) Color(0xFF0A84FF) else Color(0xFFFF453A)

                        Box(
                            modifier = Modifier
                                .offset {
                                    IntOffset(
                                        x = (wPx * piece.xPercent - 18.dp.toPx()).toInt(),
                                        y = (hPx * piece.yPercent - 18.dp.toPx()).toInt()
                                    )
                                }
                                .size(36.dp)
                                .clip(CircleShape)
                                .background(teamColor)
                                .border(2.dp, Color.White, CircleShape)
                                .clickable {
                                    if (activeTool == BoardTool.MOVE_PIECES) {
                                        selectedPieceForSub = piece
                                    }
                                }
                                .pointerInput(activeTool, index) {
                                    if (activeTool == BoardTool.MOVE_PIECES) {
                                        detectDragGestures { change, dragAmount ->
                                            change.consume()
                                            val p = currentPieces.getOrNull(index) ?: return@detectDragGestures
                                            val newX = (p.xPercent + dragAmount.x / wPx).coerceIn(0.02f, 0.98f)
                                            val newY = (p.yPercent + dragAmount.y / hPx).coerceIn(0.02f, 0.98f)

                                            pieces = currentPieces.mapIndexed { i, item ->
                                                if (i == index) item.copy(xPercent = newX, yPercent = newY) else item
                                            }.toMutableList()
                                        }
                                    }
                                },
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = "${piece.number}",
                                color = Color.White,
                                fontWeight = FontWeight.Bold,
                                fontSize = 12.sp
                            )
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(4.dp))
        }
    }

    // Modal para Configurar Modos (3x3, 4x4, 5x5, 7x7, 11x11) e Formações Táticas
    if (showFormationsDialog) {
        AlertDialog(
            onDismissRequest = { showFormationsDialog = false },
            title = { Text("Configurar Lousa Tática") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text("Número de Jogadores por Time:", fontWeight = FontWeight.Bold)
                    val modeOptions = listOf(3, 4, 5, 7, 11)
                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        modeOptions.forEach { count ->
                            FilterChip(
                                selected = matchModePlayers == count,
                                onClick = { matchModePlayers = count },
                                label = { Text("${count}x${count}") }
                            )
                        }
                    }

                    if (matchModePlayers == 11) {
                        HorizontalDivider()
                        Text("Formação Time da Casa (Baixo):", fontWeight = FontWeight.Bold)
                        val formations11 = listOf("4-3-3", "4-2-3-1", "4-4-2", "3-4-2-1", "3-5-2")
                        LazyColumn(modifier = Modifier.height(100.dp)) {
                            items(formations11) { form ->
                                FilterChip(
                                    selected = homeFormation == form,
                                    onClick = {
                                        homeFormation = form
                                        applyFormation(isHome = true, form)
                                    },
                                    label = { Text(form) },
                                    modifier = Modifier.padding(vertical = 2.dp)
                                )
                            }
                        }

                        HorizontalDivider()
                        Text("Formação Time Visitante (Topo):", fontWeight = FontWeight.Bold)
                        LazyColumn(modifier = Modifier.height(100.dp)) {
                            items(formations11) { form ->
                                FilterChip(
                                    selected = awayFormation == form,
                                    onClick = {
                                        awayFormation = form
                                        applyFormation(isHome = false, form)
                                    },
                                    label = { Text(form) },
                                    modifier = Modifier.padding(vertical = 2.dp)
                                )
                            }
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showFormationsDialog = false }) {
                    Text("Concluído")
                }
            }
        )
    }

    // Modal para Substituir ou Editar Jogador na Lousa
    if (selectedPieceForSub != null) {
        val piece = selectedPieceForSub!!
        val team = if (piece.isHome) currentMatch?.homeTeam else currentMatch?.awayTeam
        var newNumber by remember { mutableStateOf(piece.number.toString()) }
        var newName by remember { mutableStateOf(piece.name) }

        AlertDialog(
            onDismissRequest = { selectedPieceForSub = null },
            title = { Text("Opções do Jogador #${piece.number}") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text("Editar Dados da Peça:", fontWeight = FontWeight.Bold)
                    OutlinedTextField(
                        value = newNumber,
                        onValueChange = { newNumber = it },
                        label = { Text("Número do Jogador") },
                        singleLine = true
                    )
                    OutlinedTextField(
                        value = newName,
                        onValueChange = { newName = it },
                        label = { Text("Nome do Jogador") },
                        singleLine = true
                    )

                    if (team != null && team.substitutes.isNotEmpty()) {
                        HorizontalDivider()
                        Text("Substituir por um reserva do banco:", fontWeight = FontWeight.Bold)
                        LazyColumn(modifier = Modifier.height(120.dp)) {
                            items(team.substitutes) { sub ->
                                OutlinedButton(
                                    onClick = {
                                        pieces = pieces.map { p ->
                                            if (p.id == piece.id) {
                                                p.copy(
                                                    id = sub.id,
                                                    number = sub.number,
                                                    name = sub.name
                                                )
                                            } else p
                                        }.toMutableList()
                                        selectedPieceForSub = null
                                    },
                                    modifier = Modifier.fillMaxWidth().padding(vertical = 2.dp)
                                ) {
                                    Text("Entra: #${sub.number} - ${sub.name}")
                                }
                            }
                        }
                    }
                }
            },
            confirmButton = {
                Button(onClick = {
                    val num = newNumber.toIntOrNull() ?: piece.number
                    pieces = pieces.map { p ->
                        if (p.id == piece.id) p.copy(number = num, name = newName) else p
                    }.toMutableList()
                    selectedPieceForSub = null
                }) {
                    Text("Salvar")
                }
            },
            dismissButton = {
                TextButton(onClick = { selectedPieceForSub = null }) {
                    Text("Cancelar")
                }
            }
        )
    }
}

private fun androidx.compose.ui.graphics.drawscope.DrawScope.drawTacticalPath(pathData: TacticalPath) {
    if (pathData.points.size < 2) return

    val stroke = Stroke(
        width = pathData.strokeWidth,
        cap = StrokeCap.Round,
        join = StrokeJoin.Round
    )

    if (pathData.isArrow || pathData.isLine) {
        val start = pathData.points.first()
        val end = pathData.points.last()

        drawLine(
            color = pathData.color,
            start = start,
            end = end,
            strokeWidth = pathData.strokeWidth,
            cap = StrokeCap.Round
        )

        if (pathData.isArrow) {
            val angle = atan2((end.y - start.y).toDouble(), (end.x - start.x).toDouble())
            val arrowLength = 30f
            val arrowAngle = Math.toRadians(30.0)

            val arrowP1 = Offset(
                (end.x - arrowLength * cos(angle - arrowAngle)).toFloat(),
                (end.y - arrowLength * sin(angle - arrowAngle)).toFloat()
            )
            val arrowP2 = Offset(
                (end.x - arrowLength * cos(angle + arrowAngle)).toFloat(),
                (end.y - arrowLength * sin(angle + arrowAngle)).toFloat()
            )

            drawLine(color = pathData.color, start = end, end = arrowP1, strokeWidth = pathData.strokeWidth, cap = StrokeCap.Round)
            drawLine(color = pathData.color, start = end, end = arrowP2, strokeWidth = pathData.strokeWidth, cap = StrokeCap.Round)
        }
    } else {
        val path = Path().apply {
            moveTo(pathData.points.first().x, pathData.points.first().y)
            for (i in 1 until pathData.points.size) {
                lineTo(pathData.points[i].x, pathData.points[i].y)
            }
        }
        drawPath(path = path, color = pathData.color, style = stroke)
    }
}
