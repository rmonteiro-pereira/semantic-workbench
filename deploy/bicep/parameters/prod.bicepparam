using '../main.bicep'

param location = 'REPLACE_REGION'
param names = {
  monitoring: 'REPLACE_WORKSPACE'
  environment: 'REPLACE_ENVIRONMENT'
  storage: 'REPLACE_STORAGE'
  share: 'REPLACE_SHARE'
  mount: 'REPLACE_MOUNT'
  vault: 'REPLACE_VAULT'
  registry: 'REPLACE_REGISTRY'
  identity: 'REPLACE_IDENTITY'
  app: 'REPLACE_APP'
}
param subnetId = '/subscriptions/REPLACE_SUBSCRIPTION/resourceGroups/REPLACE_NETWORK_GROUP/providers/Microsoft.Network/virtualNetworks/REPLACE_VNET/subnets/REPLACE_SUBNET'
param internal = true
// The first deploy with private endpoints needs a self-hosted Azure DevOps agent inside the company network.
// Without one, set this to false for the first test. See deploy/README.md, "Before the first Azure deploy".
param enablePrivateEndpoints = true
param privateEndpointSubnetId = '/subscriptions/REPLACE_SUBSCRIPTION/resourceGroups/REPLACE_NETWORK_GROUP/providers/Microsoft.Network/virtualNetworks/REPLACE_VNET/subnets/REPLACE_PRIVATE_ENDPOINT_SUBNET'
param existingPrivateDnsZoneIds = {}
param image = 'REPLACE_REGISTRY.azurecr.io/semantic-workbench@sha256:REPLACE_DIGEST'
param entraTenantId = 'REPLACE_TENANT_ID'
param entraClientId = 'REPLACE_CLIENT_ID'
param publicUrl = 'https://REPLACE_HOST.example.invalid'
param bootstrapAdmins = ['REPLACE_VERIFIED_ADMIN']
param allowedPrincipals = ['REPLACE_VERIFIED_ADDRESS_OR_STABLE_ID']
param secretNames = {
  SW_SESSION_KEY: 'REPLACE_SESSION_SECRET_NAME'
  SW_OIDC_CLIENT_SECRET: 'REPLACE_OIDC_SECRET_NAME'
}
