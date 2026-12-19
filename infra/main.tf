# Spacelift onboarding: a harmless resource to exercise the plan -> confirm -> apply flow.
# random_pet only generates a name in state; it creates no real infrastructure and costs nothing.
# Spacelift stack setting: Project root = infra

terraform {
  required_providers {
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }
}

resource "random_pet" "orbit_mascot" {
  length    = 2
  separator = "-"
}

output "orbit_mascot" {
  value = random_pet.orbit_mascot.id
}
