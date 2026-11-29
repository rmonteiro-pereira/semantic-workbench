import { expect } from 'bun:test';
import { runInNewContext } from 'node:vm';

const networkTypes = {
  endpoint: 'Microsoft.Network/privateEndpoints',
  zone: 'Microsoft.Network/privateDnsZones',
  link: 'Microsoft.Network/privateDnsZones/virtualNetworkLinks',
  group: 'Microsoft.Network/privateEndpoints/privateDnsZoneGroups',
};
const zoneNames = ['privatelink.file.core.windows.net', 'privatelink.vaultcore.azure.net', 'privatelink.azurecr.io'];
const endpointSubnet = '/subscriptions/test/resourceGroups/network/providers/Microsoft.Network/virtualNetworks/workbench/subnets/endpoints';
/** Existing hub DNS zone fixtures. */
export const centralZones = { file: '/central/file', vault: '/central/vault', registry: '/central/registry' };

// Only the expressions used by the network properties are evaluated; unsupported ARM functions fail closed.
function networkValue(value: any, template: any, settings: Record<string, any>): any {
  if (typeof value !== 'string' || !value.startsWith('[')) return value;
  const functions = {
    parameters: (name: string) => settings[name] ?? template.parameters[name]?.defaultValue,
    variables: (name: string): any => networkValue(template.variables[name], template, settings),
    empty: (input: object) => Object.keys(input).length === 0,
    choose: (condition: boolean, yes: any, no: any) => (condition ? yes : no),
    substring: (input: string, start: number, length: number) => input.slice(start, start + length),
    lastIndexOf: (input: string, search: string) => input.lastIndexOf(search),
    format: (input: string, ...values: any[]) => input.replace(/\{(\d+)\}/g, (_, index) => values[Number(index)]),
    resourceId: (type: string, name: string) => `/created/${type}/${name}`,
    uniqueString: () => 'vnet-link',
    last: (values: string[]) => values.at(-1),
    split: (input: string, separator: string) => input.split(separator),
    replace: (input: string, search: string, replacement: string) => input.replace(search, replacement),
    environment: () => ({ suffixes: { storage: 'core.windows.net', keyvaultDns: '.vault.azure.net', acrLoginServer: '.azurecr.io' } }),
  };
  return runInNewContext(value.slice(1, -1).replace(/\bif\(/g, 'choose('), functions, { timeout: 100 });
}

/** Checks the effective compiled network resources for a deployment mode. */
export function assertPrivateNetwork(root: any, enabled: boolean, existing: Record<string, string> = {}) {
  expect(root.parameters.enablePrivateEndpoints.defaultValue).toBe(true);
  const deployment = root.resources.find((resource: any) => resource.name === 'private-endpoints');
  expect(networkValue(deployment.condition, root, { enablePrivateEndpoints: enabled })).toBe(enabled);
  expect(deployment.properties.parameters.subnetId.value).toBe("[parameters('privateEndpointSubnetId')]");
  expect(deployment.properties.parameters.existingPrivateDnsZoneIds.value).toBe("[parameters('existingPrivateDnsZoneIds')]");
  const template = deployment.properties.template;
  const settings = { subnetId: endpointSubnet, existingPrivateDnsZoneIds: existing, storageId: '/services/storage', vaultId: '/services/vault', registryId: '/services/registry' };
  const active = template.resources.filter((resource: any) => enabled && (resource.condition === undefined || networkValue(resource.condition, template, settings)));
  const byType = (type: string) => active.filter((resource: any) => resource.type === type);
  expect(byType(networkTypes.endpoint)).toHaveLength(enabled ? 3 : 0);
  expect(byType(networkTypes.group)).toHaveLength(enabled ? 3 : 0);
  expect(byType(networkTypes.zone)).toHaveLength(enabled && !Object.keys(existing).length ? 3 : 0);
  expect(byType(networkTypes.link)).toHaveLength(enabled && !Object.keys(existing).length ? 3 : 0);
  for (let index = 0; index < 3; index++) {
    assertServiceNetwork(root, enabled, existing, index, byType);
  }
  if (enabled && !Object.keys(existing).length) {
    expect(byType(networkTypes.zone).map((zone: any) => networkValue(zone.name, template, settings))).toEqual(zoneNames);
    for (const [index, link] of byType(networkTypes.link).entries()) {
      expect(networkValue(link.name, template, settings)).toBe(`${zoneNames[index]}/workbench-vnet-link`);
      expect(networkValue(link.properties.virtualNetwork.id, template, settings)).toBe(endpointSubnet.split('/subnets/')[0]);
      expect(link.properties.registrationEnabled).toBe(false);
    }
  }
}

function assertServiceNetwork(root: any, enabled: boolean, existing: Record<string, string>, index: number, byType: (type: string) => any[]) {
  const key = ['file', 'vault', 'registry'][index];
  const deployment = networkModule(root);
  const template = deployment.properties.template;
  const settings = { subnetId: endpointSubnet, existingPrivateDnsZoneIds: existing, storageId: '/services/storage', vaultId: '/services/vault', registryId: '/services/registry' };
  const moduleName = ['storage', 'key-vault', 'registry'][index];
  const service = ['storage', 'vault', 'registry'][index];
  const module = root.resources.find((resource: any) => resource.name === moduleName);
  expect(module.properties.parameters.enablePrivateEndpoints.value).toBe("[parameters('enablePrivateEndpoints')]");
  const serviceTemplate = module.properties.template;
  const resource = serviceTemplate.resources[0];
  const access = networkValue(resource.properties.publicNetworkAccess, serviceTemplate, { enablePrivateEndpoints: enabled });
  expect(access).toBe(enabled ? 'Disabled' : 'Enabled');
  if (key !== 'registry') {
    expect(networkValue(resource.properties.networkAcls.defaultAction, serviceTemplate, { enablePrivateEndpoints: enabled })).toBe(enabled ? 'Deny' : 'Allow');
  }
  expect(deployment.properties.parameters[`${service}Id`].value).toBe(`[reference(resourceId('Microsoft.Resources/deployments', '${moduleName}'), '2025-04-01').outputs.id.value]`);
  if (!enabled) return;
  const endpoint = byType(networkTypes.endpoint)[index];
  const connection = endpoint.properties.privateLinkServiceConnections[0].properties;
  expect(connection.groupIds).toEqual([key]);
  expect(connection.privateLinkServiceId).toBe(`[parameters('${service}Id')]`);
  expect(networkValue(endpoint.properties.subnet.id, template, settings)).toBe(endpointSubnet);
  const group = byType(networkTypes.group)[index];
  expect(networkValue(group.name, template, settings)).toBe(`${service}-pe/default`);
  const zoneId = group.properties.privateDnsZoneConfigs[0].properties.privateDnsZoneId;
  expect(networkValue(zoneId, template, settings)).toBe(existing[key] ?? `/created/Microsoft.Network/privateDnsZones/${zoneNames[index]}`);
}

/** Returns focused corruptions of compiled network properties. */
export function networkAlterations(original: any) {
  const alterations: Array<{ name: string; change: (root: any) => void }> = [
    {
      name: 'default',
      change: root => {
        root.parameters.enablePrivateEndpoints.defaultValue = false;
      },
    },
    {
      name: 'module condition',
      change: root => {
        networkModule(root).condition = true;
      },
    },
    {
      name: 'subnet wiring',
      change: root => {
        networkModule(root).properties.parameters.subnetId.value = 'wrong';
      },
    },
    {
      name: 'central DNS wiring',
      change: root => {
        networkModule(root).properties.parameters.existingPrivateDnsZoneIds.value = {};
      },
    },
  ];
  return [...alterations, ...serviceAlterations(), ...resourceAlterations(original)];
}

function serviceAlterations() {
  const alterations: Array<{ name: string; change: (root: any) => void }> = [];
  for (const moduleName of ['storage', 'key-vault', 'registry']) {
    for (const field of ['publicNetworkAccess', ...(moduleName === 'registry' ? [] : ['networkAcls'])]) {
      for (const enabled of [true, false]) {
        alterations.push({
          name: `${moduleName} ${field} ${enabled}`,
          change: root => {
            const module = root.resources.find((resource: any) => resource.name === moduleName);
            const value = enabled ? 'Enabled' : 'Disabled';
            const defaultAction = enabled ? 'Allow' : 'Deny';
            module.properties.template.resources[0].properties[field] = field === 'networkAcls' ? { defaultAction } : value;
          },
        });
      }
    }
    alterations.push({
      name: `${moduleName} resource ID wiring`,
      change: root => {
        const service = moduleName === 'key-vault' ? 'vault' : moduleName;
        networkModule(root).properties.parameters[`${service}Id`].value = 'wrong';
      },
    });
    alterations.push({
      name: `${moduleName} flag wiring`,
      change: root => {
        root.resources.find((resource: any) => resource.name === moduleName).properties.parameters.enablePrivateEndpoints.value = false;
      },
    });
  }
  return alterations;
}

function resourceAlterations(original: any) {
  const alterations: Array<{ name: string; change: (root: any) => void }> = [];
  const template = networkModule(original).properties.template;
  for (const [index, resource] of template.resources.entries()) {
    const fields = networkFields(resource.type);
    for (const field of fields) {
      alterations.push({
        name: `${index} ${field}`,
        change: root => {
          const changed = networkModule(root).properties.template.resources[index];
          if (field === 'condition') changed.condition = true;
          else if (field === 'name' || field === 'parent') changed.name = 'wrong';
          else if (field === 'subnet') changed.properties.subnet.id = 'wrong';
          else if (field === 'virtualNetwork') changed.properties.virtualNetwork.id = 'wrong';
          else if (field === 'registrationEnabled') changed.properties.registrationEnabled = true;
          else if (field === 'privateDnsZoneId') changed.properties.privateDnsZoneConfigs[0].properties.privateDnsZoneId = 'wrong';
          else changed.properties.privateLinkServiceConnections[0].properties[field] = 'wrong';
        },
      });
    }
    alterations.push({
      name: `${index} missing resource`,
      change: root => {
        networkModule(root).properties.template.resources.splice(index, 1);
      },
    });
  }
  return alterations;
}

function networkModule(root: any): any {
  return root.resources.find((resource: any) => resource.name === 'private-endpoints');
}

function networkFields(type: string): string[] {
  if (type === networkTypes.endpoint) return ['groupIds', 'privateLinkServiceId', 'subnet'];
  if (type === networkTypes.group) return ['privateDnsZoneId', 'parent'];
  if (type === networkTypes.zone) return ['condition', 'name'];
  return ['condition', 'name', 'virtualNetwork', 'registrationEnabled'];
}
