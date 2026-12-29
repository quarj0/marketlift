allprojects {
    repositories {
        google {
            content {
                includeGroupByRegex("com[.]android.*")
                includeGroupByRegex("androidx[.].*")
                includeGroupByRegex("com[.]google[.]android.*")
                includeGroupByRegex("com[.]google[.]firebase.*")
            }
        }
        mavenCentral()
    }
}

val newBuildDir: Directory =
    rootProject.layout.buildDirectory
        .dir("../../build")
        .get()
rootProject.layout.buildDirectory.value(newBuildDir)

subprojects {
    val newSubprojectBuildDir: Directory = newBuildDir.dir(project.name)
    project.layout.buildDirectory.value(newSubprojectBuildDir)
}
subprojects {
    project.evaluationDependsOn(":app")
}

tasks.register<Delete>("clean") {
    delete(rootProject.layout.buildDirectory)
}


// Marketlift: AGP9 legacy-KGP compatibility for package_info_plus
subprojects {
    if (name == "package_info_plus") {
        pluginManager.withPlugin("com.android.library") {
            if (providers.gradleProperty("android.builtInKotlin").orNull != "true" &&
                !pluginManager.hasPlugin("org.jetbrains.kotlin.android") &&
                !pluginManager.hasPlugin("kotlin-android")) {
                pluginManager.apply("org.jetbrains.kotlin.android")
            }
        }
    }
}
