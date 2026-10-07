package com.example.myfirstappp

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.example.myfirstappp.ui.screens.AuthScreen
import com.example.myfirstappp.ui.screens.HomeScreen
import com.example.myfirstappp.ui.screens.MatchScreen
import com.example.myfirstappp.ui.screens.SummaryScreen
import com.example.myfirstappp.ui.screens.TacticalBoardScreen
import com.example.myfirstappp.ui.theme.MyfirstApppTheme
import com.example.myfirstappp.util.CryptoUtil
import com.example.myfirstappp.viewmodel.MatchViewModel

class MainActivity : ComponentActivity() {
    private val viewModel: MatchViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            MyfirstApppTheme {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = MaterialTheme.colorScheme.background
                ) {
                    SportsApp(viewModel)
                }
            }
        }
    }
}

@Composable
fun SportsApp(viewModel: MatchViewModel) {
    val navController = rememberNavController()

    NavHost(navController = navController, startDestination = "home") {
        composable("home") {
            HomeScreen(
                viewModel = viewModel,
                onNavigateToNewMatch = { navController.navigate("match") },
                onNavigateToMatchSummary = { matchId -> 
                    val encryptedId = CryptoUtil.encrypt(matchId)
                    navController.navigate("summary/$encryptedId") 
                },
                onNavigateToAuth = { navController.navigate("auth") },
                onNavigateToTacticalBoard = { navController.navigate("tactical_board") }
            )
        }
        composable("tactical_board") {
            TacticalBoardScreen(
                viewModel = viewModel,
                onNavigateBack = { navController.popBackStack("home", inclusive = false) },
                onNavigateToAuth = { navController.navigate("auth") }
            )
        }
        composable("auth") {
            AuthScreen(
                viewModel = viewModel,
                onAuthSuccess = { navController.popBackStack("home", inclusive = false) },
                onNavigateBack = { navController.popBackStack() }
            )
        }
        composable("match") {
            MatchScreen(
                viewModel = viewModel,
                onFinishMatch = { 
                    val currentMatchId = viewModel.currentMatch.value?.id
                    if (currentMatchId != null) {
                        val encryptedId = CryptoUtil.encrypt(currentMatchId)
                        navController.navigate("summary/$encryptedId") {
                            popUpTo("home") // Remove match screen from backstack
                        }
                    } else {
                        navController.popBackStack()
                    }
                }
            )
        }
        composable(
            "summary/{encryptedMatchId}",
            arguments = listOf(navArgument("encryptedMatchId") { type = NavType.StringType })
        ) { backStackEntry ->
            val encryptedMatchId = backStackEntry.arguments?.getString("encryptedMatchId") ?: ""
            val matchId = CryptoUtil.decrypt(encryptedMatchId)
            SummaryScreen(
                matchId = matchId,
                viewModel = viewModel,
                onNavigateBack = { navController.popBackStack("home", inclusive = false) }
            )
        }
    }
}
